import { app } from "electron"
import { startBackup } from "../data/backup"
import { spawn, execFile } from "child_process"
import { createHash } from "crypto"
import { constants, createWriteStream } from "fs"
import { access, mkdir, readdir, rm } from "fs/promises"
import path from "path"
import { Readable, Transform } from "stream"
import { pipeline } from "stream/promises"
import { promisify } from "util"
import type { UpdateStatus } from "../../types/Main"
import { saveAndClose } from "./close"
import { isSigned } from "./updateSignature"
import { getMacBundlePath, MAC_SWAP_SCRIPT, pickUpdate, type Release, type Update } from "./updaterHelper"

const run = promisify(execFile)

// Built by .github/workflows/mac-app.yml
// electron-updater is not used, as it needs an app signed with a paid Apple Developer account on Mac
const LATEST_RELEASE_URL = "https://api.github.com/repos/jjhiggins96/FreeShow-HopeUC/releases/latest"
const CHECK_TIMEOUT = 15_000
// give up if no data has arrived for this long
const STALL_TIMEOUT = 60_000

// not inside the "update" folder, as that is emptied before each update
const workFolder = () => path.join(app.getPath("userData"), "update")
const previousFolder = () => path.join(app.getPath("userData"), "previous-version")

let status: UpdateStatus = { state: "idle" }
let update: Update | null = null

export function getUpdateStatus() {
    return status
}

export async function checkForUpdate(): Promise<UpdateStatus> {
    if (isBusy()) return status

    // only the packaged Mac app has a version that can be replaced
    if (process.platform !== "darwin" || !app.isPackaged) {
        return (status = { state: "unsupported" })
    }

    status = { state: "checking" }
    try {
        const response = await fetch(LATEST_RELEASE_URL, { signal: AbortSignal.timeout(CHECK_TIMEOUT) })
        // 404 = nothing has been released yet
        if (!response.ok && response.status !== 404) throw new Error(`GitHub answered ${response.status}`)

        update = response.status === 404 ? null : pickUpdate((await response.json()) as Release, app.getVersion(), process.arch)
        if (update && !(await hasOurSignature(update))) {
            console.error(`Version ${update.version} is not signed by us`)
            update = null
            return (status = { state: "error", error: "signature" })
        }
        status = update ? { state: "available", version: update.version } : { state: "latest" }
    } catch (err) {
        console.error("Could not check for updates:", err)
        update = null
        status = { state: "error", error: "check" }
    }

    return status
}

export async function installUpdate() {
    if (isBusy() || !update) return
    const { version, url, sha256 } = update

    const currentApp = getMacBundlePath(process.execPath)
    // an app opened from the installer or the Downloads folder runs from a read-only copy
    if (!currentApp || !(await canReplace(currentApp))) {
        status = { state: "error", error: "location" }
        return
    }

    status = { state: "downloading", version, percent: 0 }
    try {
        const folder = workFolder()
        await rm(folder, { recursive: true, force: true })
        await mkdir(folder, { recursive: true })

        const zipPath = path.join(folder, "update.zip")
        await download(url, zipPath, sha256, (percent) => (status = { state: "downloading", version, percent }))

        status = { state: "installing", version }
        const newApp = await unpack(zipPath, folder, currentApp)
        await rm(zipPath, { force: true })

        switchTo(newApp, currentApp, version)
    } catch (err) {
        console.error("Could not update:", err)
        status = { state: "error", error: "install" }
    }
}

// This covers the checksum, which the download is compared with before it's opened.
// The checksum alone comes from GitHub, so it would also match files that someone else had put there.
async function hasOurSignature(newVersion: Update) {
    if (!newVersion.signatureUrl) return false

    const response = await fetch(newVersion.signatureUrl, { signal: AbortSignal.timeout(CHECK_TIMEOUT) })
    if (!response.ok) throw new Error(`Signature answered ${response.status}`)
    return isSigned(newVersion, await response.text())
}

/** The version that was replaced by the last update (or by switching back), when it is still here */
export async function getPreviousVersion(): Promise<string | null> {
    if (process.platform !== "darwin" || !app.isPackaged) return null

    try {
        return await getPlistValue(await findApp(previousFolder()), "CFBundleShortVersionString")
    } catch {
        return null // nothing has been replaced yet
    }
}

export async function goBack() {
    if (isBusy()) return

    const currentApp = getMacBundlePath(process.execPath)
    if (!currentApp || !(await canReplace(currentApp))) {
        status = { state: "error", error: "location" }
        return
    }

    status = { state: "installing" }
    try {
        const previousApp = await findApp(previousFolder())
        await checkApp(previousApp, currentApp)
        const version = await getPlistValue(previousApp, "CFBundleShortVersionString")

        await rm(workFolder(), { recursive: true, force: true })
        await mkdir(workFolder(), { recursive: true })

        switchTo(previousApp, currentApp, version)
    } catch (err) {
        console.error("Could not switch back:", err)
        status = { state: "error", error: "go_back" }
    }
}

// Saves, copies the shows and settings, then closes. The screens stay on until the copy is done.
function switchTo(newApp: string, currentApp: string, version: string) {
    status = { state: "installing", version }

    saveAndClose(async () => {
        const copy = await startBackup({ safetyCopyBefore: version })
        if (!copy) {
            status = { state: "error", error: "copy" }
            return false
        }

        // the running app can't replace itself, so this waits for it to close, then swaps and reopens
        spawn("/bin/sh", ["-c", MAC_SWAP_SCRIPT, "update", String(process.pid), currentApp, newApp, workFolder(), previousFolder()], { detached: true, stdio: "ignore" }).unref()
        return true
    })
}

function isBusy() {
    return status.state === "checking" || status.state === "downloading" || status.state === "installing"
}

async function canReplace(appPath: string) {
    try {
        await access(path.dirname(appPath), constants.W_OK)
        await access(appPath, constants.W_OK)
        return true
    } catch {
        return false
    }
}

async function download(url: string, filePath: string, sha256: string, onProgress: (percent: number) => void) {
    const abort = new AbortController()
    let stallTimer = setTimeout(() => abort.abort(), STALL_TIMEOUT)

    try {
        const response = await fetch(url, { signal: abort.signal })
        if (!response.ok || !response.body) throw new Error(`Download answered ${response.status}`)

        const total = Number(response.headers.get("content-length")) || 0
        const hash = createHash("sha256")
        let received = 0

        const track = new Transform({
            transform(chunk: Buffer, _encoding, callback) {
                clearTimeout(stallTimer)
                stallTimer = setTimeout(() => abort.abort(), STALL_TIMEOUT)

                hash.update(chunk)
                received += chunk.length
                if (total) onProgress(Math.min(100, Math.floor((received / total) * 100)))
                callback(null, chunk)
            }
        })

        await pipeline(Readable.fromWeb(response.body as any), track, createWriteStream(filePath), { signal: abort.signal })
        if (hash.digest("hex") !== sha256) throw new Error("The download does not match the release")
    } finally {
        clearTimeout(stallTimer)
    }
}

async function unpack(zipPath: string, folder: string, currentApp: string) {
    const unpacked = path.join(folder, "new")
    await run("/usr/bin/ditto", ["-x", "-k", zipPath, unpacked])

    const newApp = await findApp(unpacked)
    await checkApp(newApp, currentApp)
    return newApp
}

async function findApp(folder: string) {
    const appName = (await readdir(folder)).find((name) => name.endsWith(".app"))
    if (!appName) throw new Error(`No app in ${folder}`)
    return path.join(folder, appName)
}

// complete, and the same app as this one
async function checkApp(newApp: string, currentApp: string) {
    await run("/usr/bin/codesign", ["--verify", "--deep", "--strict", newApp])
    const [newId, currentId] = await Promise.all([getPlistValue(newApp, "CFBundleIdentifier"), getPlistValue(currentApp, "CFBundleIdentifier")])
    if (newId !== currentId) throw new Error(`Unexpected app: ${newId}`)
}

async function getPlistValue(appPath: string, key: string) {
    const { stdout } = await run("/usr/bin/plutil", ["-extract", key, "raw", path.join(appPath, "Contents", "Info.plist")])
    return stdout.trim()
}
