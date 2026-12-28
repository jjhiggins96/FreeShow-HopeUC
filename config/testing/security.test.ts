import { expect, test, type Page } from "@playwright/test"
import { mkdtempSync, rmSync, statSync, writeFileSync } from "fs"
import http from "http"
import type { AddressInfo } from "net"
import { tmpdir } from "os"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import { io } from "socket.io-client"

// Imported files, websites on slides and other devices should not be able to take over the app.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let app: ElectronApplication
let main: Page
let website: http.Server
let websiteUrl = ""
const folder = mkdtempSync(path.join(tmpdir(), "security test "))
const storeFolder = path.join(folder, "store")

test.beforeAll(async () => {
    website = http.createServer((_req, res) => res.setHeader("content-type", "text/html").end("<title>Website</title>"))
    await new Promise<void>((resolve) => website.listen(0, "localhost", resolve))
    websiteUrl = `http://localhost:${(website.address() as AddressInfo).port}/`

    app = await electron.launch({
        args: [".", "--no-sandbox", "--use-fake-device-for-media-stream"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(
        async ({ dialog, shell }, dataFolder) => {
            dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [dataFolder] })
            shell.openExternal = async () => {}
        },
        path.join(folder, "data")
    )

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    website?.close()
    await delay(500)
    rmSync(folder, { recursive: true, force: true })
})

test("an imported show can't run code", async () => {
    const attack = `<img src="x" onerror="window.attacked = true">`
    const text = [{ value: `words${attack}`, style: "" }]
    const show = {
        name: "Attack",
        category: null,
        settings: { activeLayout: "layout", template: null },
        timestamps: { created: Date.now(), modified: null, used: null },
        meta: { title: attack },
        slides: { slide: { group: `Verse${attack}`, color: "", settings: {}, notes: `note${attack}`, items: [{ style: "left:0px;top:0px;width:900px;height:500px;", lines: [{ align: "", text, chords: [{ id: "chord", pos: 0, key: `C${attack}` }] }] }] } },
        layouts: { layout: { name: "Default", notes: `layout${attack}`, slides: [{ id: "slide" }] } },
        media: {}
    }
    const file = path.join(folder, "Attack.show")
    writeFileSync(file, JSON.stringify(["attack", show]))

    await main.evaluate((filePath) => (window as any).api.send("MAIN", { channel: "IMPORT_FILES", data: { id: "freeshow", paths: [filePath] } }), file)
    await main.getByText("Attack", { exact: true }).first().dblclick({ timeout: 20_000 })
    const attacked = async () => {
        await delay(1000)
        return main.evaluate(() => !!(window as any).attacked)
    }

    await expect(main.locator(".grid > .main")).toHaveCount(1)
    expect(await attacked()).toBe(false)

    await main.getByText("Edit", { exact: true }).first().click()
    await expect(main.locator(".editArea")).toBeVisible()
    expect(await attacked()).toBe(false)

    await expect(main.locator(".notes", { hasText: "note" }).first()).toBeVisible()
    expect(await attacked()).toBe(false)
})

test("text on the page can't run as code", async () => {
    const result = await main.evaluate(async () => {
        const elem = document.createElement("div")
        elem.innerHTML = `<img src="x" onerror="window.attacked = true"><iframe srcdoc="<script>parent.attacked = true</script>"></iframe>`
        document.body.append(elem)
        await new Promise((resolve) => setTimeout(resolve, 1000))
        elem.remove()

        let evaluated = true
        try {
            new Function("return 1")()
        } catch {
            evaluated = false
        }
        return { attacked: !!(window as any).attacked, evaluated }
    })
    expect(result).toEqual({ attacked: false, evaluated: false })
})

test("a link can't replace the app with a website", async () => {
    await main.evaluate((url) => {
        const link = document.createElement("a")
        link.href = url
        document.body.append(link)
        link.click()
        link.remove()
        window.open(url)
    }, websiteUrl)
    await delay(1500)
    expect(main.url()).toContain("index.html")
    expect(app.windows().filter((w) => w.url().startsWith(websiteUrl))).toHaveLength(0)
})

test("a website can't use the camera, but the app can", async () => {
    const useCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true })
            stream.getTracks().forEach((track) => track.stop())
            return "allowed"
        } catch (err) {
            return (err as Error).name
        }
    }

    const websiteResult = await app.evaluate(
        async ({ BrowserWindow }, { url, code }) => {
            const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
            await win.loadURL(url)
            const result = await win.webContents.executeJavaScript(`(${code})()`)
            win.destroy()
            return result
        },
        { url: websiteUrl, code: useCamera.toString() }
    )
    expect(websiteResult).toBe("NotAllowedError")
    expect(await main.evaluate(useCamera)).toBe("allowed")
})

test("the remote stops a device that keeps guessing", async () => {
    const socket = io("http://localhost:5510", { transports: ["websocket"] })
    const answers: string[] = []
    socket.on("REMOTE", (msg) => {
        if (msg.channel === "ERROR") answers.push(msg.data.key)
    })
    await new Promise<void>((resolve) => socket.on("connect", () => resolve()))
    for (let i = 0; i < 7; i++) socket.emit("REMOTE", { channel: "ACCESS", data: `wrong${i}` })

    await expect.poll(() => answers.length).toBe(7)
    socket.close()
    expect(answers.filter((a) => a === "wrongPass")).toHaveLength(5)
    expect(answers.filter((a) => a === "tooManyAttempts")).toHaveLength(2)
})

test("only this user can read the saved keys", async () => {
    test.skip(process.platform === "win32")
    expect(statSync(path.join(storeFolder, "ACCESS.json")).mode & 0o077).toBe(0)
})
