import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// The X on a screen that opened on the computer itself.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const [storeFolder, dataFolder] = folders.map((a) => a.name)

/** every window, as the system sees them */
const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ id: w.id, url: w.webContents.getURL(), visible: w.isVisible(), bounds: w.getBounds() })))
const screenWindow = async () => (await windows()).find((w) => w.id !== mainId && w.url.includes("index.html"))
const screenVisible = async () => !!(await screenWindow())?.visible
const buttonVisible = async () => !!(await windows()).find((w) => w.url.includes("closeScreen.html"))?.visible
const buttonPage = () => app.windows().find((w) => w.url().includes("closeScreen.html"))!
let mainId = 0

/** the test has no real mouse, so say where it is */
const mouse = (x: number, y: number) =>
    app.evaluate(
        ({ screen }, point) => {
            screen.getCursorScreenPoint = () => point
        },
        { x, y }
    )
async function moveMouse(x: number, y: number) {
    await mouse(x, y)
    await delay(400)
    await mouse(x + 5, y + 5)
}

const turnOn = async () => {
    await main.locator("#audience_screens_button").evaluate((button: HTMLElement) => button.click())
    await expect.poll(screenVisible).toBe(true)
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
    }, dataFolder)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)
    // a screen is only allowed on the same display when it doesn't cover a large app window
    mainId = await (
        await app.browserWindow(main)
    ).evaluate((w) => {
        w.unmaximize()
        w.setMinimumSize(1, 1)
        w.setBounds({ x: 0, y: 0, width: 900, height: 500 })
        return w.id
    })

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
    await expect.poll(async () => !!(await screenWindow()), { timeout: 20_000 }).toBe(true)
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

test("The X closes a screen on the computer", async () => {
    await turnOn()
    const { bounds } = (await screenWindow())!

    await moveMouse(bounds.x + 200, bounds.y + 200)
    await expect.poll(buttonVisible).toBe(true)
    const button = (await windows()).find((w) => w.url.includes("closeScreen.html"))!
    // in the corner of the part that is on this display, a screen can be larger than that
    const display = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds)
    const right = Math.min(bounds.x + bounds.width, display.x + display.width)
    expect(button.bounds).toEqual({ x: right - 64, y: bounds.y + 16, width: 48, height: 48 })

    // goes away when the mouse rests, and comes back
    await expect.poll(buttonVisible, { timeout: 6_000 }).toBe(false)
    await moveMouse(bounds.x + 300, bounds.y + 300)
    await expect.poll(buttonVisible).toBe(true)

    await buttonPage().locator("a").click()
    await expect.poll(screenVisible).toBe(false)
    await expect.poll(buttonVisible).toBe(false)
    // the app knows it's off
    await expect(main.locator("#audience_screens_button")).toHaveClass(/\boff\b/)
})

test("It works again the next time", async () => {
    await turnOn()
    const { bounds } = (await screenWindow())!
    await moveMouse(bounds.x + 200, bounds.y + 200)
    await expect.poll(buttonVisible).toBe(true)
    await buttonPage().locator("a").click()
    await expect.poll(screenVisible).toBe(false)
})

test("No X on a projector", async () => {
    await turnOn()
    const { bounds } = (await screenWindow())!
    // the screen is on a display to the right of the computer's own
    await app.evaluate(({ screen }, left) => {
        const computer = { ...screen.getPrimaryDisplay(), id: -1, bounds: { x: left - 1000, y: 0, width: 1000, height: 800 } }
        screen.getPrimaryDisplay = () => computer
        screen.getDisplayMatching = () => computer
    }, bounds.x)
    await moveMouse(bounds.x + 200, bounds.y + 200)
    for (let i = 0; i < 10; i++) {
        expect(await buttonVisible()).toBe(false)
        await delay(100)
    }
    expect(await screenVisible()).toBe(true)
})
