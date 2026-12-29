// Opens a packaged Mac app with empty settings, then updates it the way "Get the latest update" does.
// Then switches back to the version before that.
// Fails if the main window does not load, or if the app is not replaced and reopened.
// Usage: node scripts/macos/smokeTest.js <path to installed .app> <screenshot.png>
const { _electron: electron } = require("playwright")
const { execFileSync } = require("child_process")
const { createHash } = require("crypto")
const { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } = require("fs")
const { createServer } = require("http")
const { tmpdir } = require("os")
const { join } = require("path")
const { getRequirement } = require("./stableIdentity")

const [appPath, screenshotPath] = process.argv.slice(2)
const TIMEOUT = 90_000
const MARKER = join("Contents", "Resources", "updated.txt")

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const tempFolder = () => mkdtempSync(join(tmpdir(), "hope-uc-"))

async function until(description, check) {
    const deadline = Date.now() + TIMEOUT
    while (Date.now() < deadline) {
        const result = await check()
        if (result) return result
        await wait(500)
    }
    throw new Error(`Timed out: ${description}`)
}

// the same app with an extra file, so it can be told apart after the update
function createNextVersion() {
    const folder = tempFolder()
    const nextApp = join(folder, "Hope UC Studio.app")
    const zipPath = join(folder, "next.zip")
    execFileSync("ditto", [appPath, nextApp])
    writeFileSync(join(nextApp, MARKER), "updated")
    execFileSync("codesign", ["--force", "--sign", "-", "--preserve-metadata=entitlements,requirements", nextApp])

    // macOS keeps the permissions of the installed app only if the next version meets the installed one's requirement
    const plist = join(appPath, "Contents", "Info.plist")
    const appId = execFileSync("plutil", ["-extract", "CFBundleIdentifier", "raw", plist], { encoding: "utf8" }).trim()
    const installed = execFileSync("codesign", ["--display", "-r", "-", appPath], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
    if (!installed.includes(getRequirement(appId))) throw new Error(`Unexpected identity: ${installed}`)
    execFileSync("codesign", ["--verify", "-R", `=${installed.slice(installed.indexOf("=>") + 2).trim()}`, nextApp])
    console.log("The next version counts as the same app:", installed)

    execFileSync("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", nextApp, zipPath])
    return readFileSync(zipPath)
}

async function serveRelease(zip) {
    const server = createServer((_req, res) => {
        res.setHeader("content-length", zip.length)
        res.end(zip)
    })
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))

    const asset = {
        name: `Hope-UC-Studio-mac-${process.arch}.zip`,
        browser_download_url: `http://127.0.0.1:${server.address().port}/next.zip`,
        digest: `sha256:${createHash("sha256").update(zip).digest("hex")}`
    }
    return { tag_name: "v999.0.0", assets: [asset] }
}

function isRunning(executablePath) {
    try {
        return execFileSync("pgrep", ["-f", `^${executablePath}`], { encoding: "utf8" }).trim()
    } catch {
        return ""
    }
}

async function run() {
    const release = await serveRelease(createNextVersion())

    const binFolder = join(appPath, "Contents", "MacOS")
    const executablePath = join(binFolder, readdirSync(binFolder)[0])
    const app = await electron.launch({ executablePath, env: { ...process.env, FS_MOCK_STORE_PATH: tempFolder() }, timeout: TIMEOUT })
    app.process().stderr.on("data", (data) => console.error(String(data).trimEnd()))

    // first start asks for a data folder
    await app.evaluate(({ dialog }, folder) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, tempFolder())

    const info = await app.evaluate(({ app }) => ({ name: app.getName(), version: app.getVersion(), userData: app.getPath("userData"), packaged: app.isPackaged }))
    console.log(info)
    if (!info.packaged) throw new Error("Not a packaged app")

    // a small loading window opens before the main one
    const window = await until("main window opens", () => app.windows().find((a) => a.url().includes("index.html")))
    await window.locator(".top, .popup").first().waitFor({ state: "visible", timeout: TIMEOUT })
    await wait(3000)
    await window.screenshot({ path: screenshotPath })
    console.log("Main window loaded:", await window.title())

    // answer the release check with the next version
    await app.evaluate((_electron, nextRelease) => {
        const realFetch = globalThis.fetch
        globalThis.fetch = async (url, options) => (String(url).includes("/releases/latest") ? Response.json(nextRelease) : realFetch(url, options))
    }, release)

    const oldProcess = app.process()
    const send = (channel) => window.evaluate((id) => window.api.send("MAIN", { channel: id }), channel)
    await send("UPDATE_CHECK")
    await wait(2000)
    await send("UPDATE_INSTALL")

    await until("the app closes", () => oldProcess.exitCode !== null || oldProcess.signalCode !== null)
    console.log("Closed for the update")
    await until("the app is replaced", () => existsSync(join(appPath, MARKER)))
    console.log("Replaced")
    await until("the new version opens", () => isRunning(executablePath))
    await wait(8000)
    if (!isRunning(executablePath)) throw new Error("The new version closed again")
    execFileSync("codesign", ["--verify", "--deep", "--strict", appPath])
    console.log("New version is running")

    await switchBack(executablePath, info.userData)
}

// the version that was just replaced is still on the computer
async function switchBack(executablePath, userData) {
    const previousApp = join(userData, "previous-version", "Hope UC Studio.app")
    const processId = isRunning(executablePath).split("\n")[0]
    execFileSync("kill", ["-9", processId]) // a normal quit would ask first
    await until("the new version closes", () => !isRunning(executablePath))
    if (!existsSync(previousApp) || existsSync(join(previousApp, MARKER))) throw new Error("The replaced version was not kept")

    const dataFolder = tempFolder()
    const storeFolder = tempFolder()
    writeFileSync(join(storeFolder, "config.json"), JSON.stringify({ dataPath: dataFolder }))
    const app = await electron.launch({ executablePath, env: { ...process.env, FS_MOCK_STORE_PATH: storeFolder }, timeout: TIMEOUT })
    const window = await until("main window opens again", () => app.windows().find((a) => a.url().includes("index.html")))
    await window.locator(".top, .popup").first().waitFor({ state: "visible", timeout: TIMEOUT })
    await wait(3000)

    // finish the setup when it shows, then quitting has to ask first
    const start = window.locator(".popup button.start")
    if (await start.isVisible()) {
        await window.locator(".popup .button-trigger").first().click()
        await start.click()
        await window.locator("#guideButtons").getByText("Skip").click()
    }
    await app.evaluate(({ app }) => void setTimeout(() => app.quit()))
    const question = window.locator(".popup").filter({ hasText: "Are you sure you want to quit?" })
    await question.waitFor({ state: "visible", timeout: TIMEOUT })
    await question.getByText("Cancel").click()
    await question.waitFor({ state: "hidden", timeout: TIMEOUT })
    console.log("Asked before quitting, and stayed open")

    const oldProcess = app.process()
    await window.evaluate(() => window.api.send("MAIN", { channel: "UPDATE_GO_BACK" }))
    await until("the app closes to switch back", () => oldProcess.exitCode !== null || oldProcess.signalCode !== null)
    await until("the previous version is back", () => existsSync(appPath) && !existsSync(join(appPath, MARKER)))
    await until("the previous version opens", () => isRunning(executablePath))
    await until("the other version is kept", () => existsSync(join(previousApp, MARKER)))
    execFileSync("codesign", ["--verify", "--deep", "--strict", appPath])

    const copies = readdirSync(dataFolder, { recursive: true }).filter((name) => String(name).includes("_before-"))
    if (copies.length !== 1) throw new Error(`Expected one safety copy, found: ${copies.join(", ") || "none"}`)
    console.log("Switched back, with a safety copy:", copies[0])
}

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error(err)
        process.exit(1)
    })
