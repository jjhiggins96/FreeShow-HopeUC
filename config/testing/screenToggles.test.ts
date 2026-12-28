import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// The Audience & Stage buttons in the top bar.
// Requires a build: npm run build

const SCREENSHOTS = process.env.LAYOUT_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]

const button = (group: "audience" | "stage") => main.locator(`#${group}_screens_button`)
const list = (group: string) => settingsWindow().getByTestId(`screens_${group}`)
const settingsWindow = () => main.getByTestId("settings_window")
const isOn = (group: "audience" | "stage") => expect(button(group)).toHaveClass(/\bon\b/)
const isOff = (group: "audience" | "stage") => expect(button(group)).toHaveClass(/\boff\b/)

/** how many screens are really shown */
const visibleScreens = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().includes("index.html") && w.getTitle() !== "Hope UC Studio" && w.isVisible()).length)

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await main.waitForTimeout(700)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

async function turnOff(group: "audience" | "stage") {
    await button(group).click()
    await isOn(group)
    await button(group).click()
    await isOff(group)
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${folders[0].name}`],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: folders[1].name }
    })
    await app.evaluate(async ({ dialog, screen }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        dialog.showOpenDialogSync = (): any => [folder]
        // pretend displays, the app is on the first one
        const display = screen.getPrimaryDisplay()
        const make = (id: number, label: string, x: number, width = 1280, height = 720) => ({ ...display, id, label, internal: id === 1, scaleFactor: 1, bounds: { x, y: 0, width, height }, workArea: { x, y: 0, width, height }, size: { width, height }, workAreaSize: { width, height } })
        const displays = [make(1, "Built-in Display", 0, 1400, 900), make(2, "Projector", 3000), make(3, "Stage TV", 5000)]
        screen.getAllDisplays = () => displays
    }, folders[2].name)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), new Promise((resolve) => setTimeout(resolve, 5_000))]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    folders.forEach((a) => a.removeCallback())
})

test("Stage opens Screen Configuration when there is no stage screen", async () => {
    await isOff("audience")
    await isOff("stage")
    await screenshot("toggles_off")

    // a stage layout to show
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data: "edit_layouts" })))
    await main.getByText("New layout").first().click()
    await main.locator(".top").getByText("Show", { exact: true }).click()

    await button("stage").click()
    await expect(settingsWindow()).toBeVisible()

    // move the audience screen away from the app, as a screen that covers it is not shown
    const output = settingsWindow().locator(".textfield", { hasText: "Output" }).first()
    await output.click()
    await output.locator("li", { hasText: "Projector" }).first().click()

    await list("stage").locator(".header button").last().click()
    await main.getByTestId("screen_menu").getByRole("menuitem", { name: "Stage TV" }).click()
    await expect(list("stage").locator(".row")).toHaveCount(1)
    await expect(button("stage")).toHaveAttribute("data-title", "Enable Stage Screens")
})

test("The buttons turn the screens on and off, together with Screen Configuration", async () => {
    // the switch in the window follows the button, and the button follows the switch
    const stageSwitch = list("stage").locator("[role=switch]")
    await button("stage").evaluate((elem: HTMLElement) => elem.click())
    await isOn("stage")
    await isOff("audience")
    await expect(stageSwitch).toHaveAttribute("aria-checked", "true")
    await expect.poll(visibleScreens).toBe(1)
    await stageSwitch.click()
    await isOff("stage")
    await expect.poll(visibleScreens).toBe(0)

    await settingsWindow().locator(".window-close").click()
    await expect(settingsWindow()).toHaveCount(0)

    await button("audience").click()
    await isOn("audience")
    await isOff("stage")
    await expect.poll(visibleScreens).toBe(1)
    await screenshot("toggles_audience")

    await button("stage").click()
    await isOn("stage")
    await expect.poll(visibleScreens).toBe(2)
    await screenshot("toggles_both")

    // one click asks first
    await button("audience").click()
    await expect(main.getByText("Click again to confirm")).toBeVisible()
    await screenshot("toggles_confirm")
    await expect(main.getByText("Click again to confirm")).toHaveCount(0)
    await isOn("audience")

    await turnOff("audience")
    await isOn("stage")
    await expect.poll(visibleScreens).toBe(1)
    await turnOff("stage")
    await expect.poll(visibleScreens).toBe(0)
})

test("The buttons work in service mode", async () => {
    await main.locator('.top button[data-title*="volunteers"]').click()
    await expect(main.getByText("Exit service mode")).toBeVisible()

    await button("audience").click()
    await isOn("audience")
    await button("stage").click()
    await isOn("stage")
    await screenshot("toggles_service")
    await turnOff("audience")
    await turnOff("stage")
    await expect.poll(visibleScreens).toBe(0)
})
