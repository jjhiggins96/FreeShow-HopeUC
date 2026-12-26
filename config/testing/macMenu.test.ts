import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Settings opens from the macOS menu bar, so there is no button for it in the window.
// The window is told that it runs on macOS, so this can be tested on any system.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.SETTINGS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]

const settingsTitle = () => main.locator("h2", { hasText: "General" })
const clickMenu = (id = "open_settings") => app.evaluate(({ BrowserWindow }, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data })), id)

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(800)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: folders[0].name }
    })
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        ;(process as any).getBuiltinModule("os").platform = () => "darwin"
    }, folders[1].name)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

test("Does nothing while a popup is open", async () => {
    await clickMenu()
    await delay(500)
    await expect(settingsTitle()).toHaveCount(0)

    // first time setup
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
})

test("Opens settings from the menu bar", async () => {
    await expect(main.locator(".top button[data-title*='Drawing' i]")).toBeVisible()
    await expect(main.locator(".top button[data-title*='Settings' i]")).toHaveCount(0)

    await clickMenu()
    await expect(settingsTitle()).toBeVisible()
    await screenshot("mac-settings")

    // each page has its own menu item
    const pages = { display_settings: "Screens", looks: "Looks", styles: "Styles", audio: "Audio", connection: "Connection", files: "Storage", profiles: "Profiles", other: "Other", general: "General" }
    for (const [id, title] of Object.entries(pages)) {
        await clickMenu(`open_settings_${id}`)
        await expect(main.locator("h2", { hasText: title })).toBeVisible()
    }

    await main.locator(".top").getByRole("button", { name: "Show" }).click()
    await expect(settingsTitle()).toHaveCount(0)
})

test("Stays closed in service mode", async () => {
    await main.locator(".top button[data-title*='Lock Hope UC S' i]").click()
    await expect(main.locator(".top").getByRole("button", { name: "Stage" })).toHaveCount(0)

    await clickMenu()
    await clickMenu("open_settings_general")
    await delay(500)
    await expect(settingsTitle()).toHaveCount(0)
    await screenshot("mac-service-mode")
})
