import { expect, test, type Locator, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Screen Configuration, with several pretend displays.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.SETTINGS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]

const clickMenu = (id: string) => app.evaluate(({ BrowserWindow }, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data })), id)

const settingsWindow = () => main.getByTestId("settings_window")
const items = (group: "audience" | "stage") => settingsWindow().getByTestId(`screens_${group}`).locator(".row")
const boxes = () => settingsWindow().getByTestId("screen_outputs").locator(".output")
const details = () => settingsWindow().getByTestId("output_details")
const field = (label: string) => settingsWindow().locator(".textfield", { hasText: label }).locator("input").first()

async function add(group: "audience" | "stage", name: string) {
    await settingsWindow().getByTestId(`screens_${group}`).locator(".header button").last().click()
    await main.getByTestId("screen_menu").getByRole("menuitem", { name }).click()
}
async function choose(label: string, option: string) {
    const dropdown = settingsWindow().locator(".textfield", { hasText: label }).first()
    await dropdown.click()
    await dropdown.locator("li", { hasText: option }).first().click()
}
async function fill(input: Locator, value: number | string) {
    await input.fill(String(value))
    await input.blur()
}

type OutputWindow = { title: string; x: number; y: number; width: number; height: number; visible: boolean }
const outputWindows = () =>
    app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
            .filter((w) => w.webContents.getURL().includes("index.html") && w.getTitle() !== "Hope UC Studio")
            .map((w) => ({ title: w.getTitle(), ...w.getBounds(), visible: w.isVisible() }))
    ) as Promise<OutputWindow[]>
const visibleAt = async () =>
    (await outputWindows())
        .filter((a) => a.visible)
        .map((a) => a.x)
        .sort((a, b) => a - b)

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(800)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

/** what each window shows, by its position */
async function capture(name: string) {
    if (!SCREENSHOTS) return
    await delay(2500)
    for (const page of app.windows()) {
        if (page === main || !page.url().includes("index.html")) continue
        const bounds = await (await app.browserWindow(page)).evaluate((w: any) => ({ ...w.getBounds(), visible: w.isVisible() }))
        if (bounds.visible) await page.screenshot({ path: `${SCREENSHOTS}/${name}-${bounds.x}-${bounds.y}.png` })
    }
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: folders[0].name }
    })
    await app.evaluate(async ({ dialog, screen }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        // the app is on the first one
        const display = screen.getPrimaryDisplay()
        const make = (id: number, label: string, x: number, width = 1280, height = 720) => ({ ...display, id, label, internal: id === 1, scaleFactor: 1, displayFrequency: 60, bounds: { x, y: 0, width, height }, workArea: { x, y: 0, width, height }, size: { width, height }, workAreaSize: { width, height } })
        const list = [make(1, "Built-in Display", 0, 1400, 900), make(2, "Left Projector", 3000), make(3, "Right Projector", 5000), make(4, "Stage TV", 7000)]
        screen.getAllDisplays = () => list
    }, folders[1].name)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    // first time setup
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
    await expect(main.locator(".popup")).toHaveCount(0)

    // something to show
    await clickMenu("new_event")
    await clickMenu("new_song")
    await main.locator(".popup").getByPlaceholder("[Verse]").fill("Title=Wide Song\n\n[Verse]\nThis line goes across every display\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".popup")).toHaveCount(0)
    await main.locator(".grid > .main").first().click()

    await clickMenu("edit_layouts")
    await main.getByText("New layout").first().click()
    await delay(300)
    await clickMenu("show")
    await clickMenu("configure_screens")
    await expect(settingsWindow()).toContainText("Screen Configuration")
})

test.afterAll(async () => {
    await app?.evaluate(({ app: a }) => a.exit()).catch(() => null)
})

test("Moves a screen to another display, and to a part of it", async () => {
    await expect(items("audience")).toHaveCount(1)
    await choose("Output", "Left Projector")
    await expect(boxes()).toHaveText(["Left Projector"])
    await expect(items("audience").first()).toContainText("1280 x 720")
    await settingsWindow().getByTestId("screens_audience").locator("[role=switch]").click()
    await expect.poll(visibleAt).toEqual([3000])

    await choose("Output Target", "2 x 1")
    await expect(items("audience").first()).toContainText("640 x 720")
    await expect.poll(async () => (await outputWindows()).find((a) => a.visible)?.width).toBe(640)
    await choose("Output Target", "Full")
    await expect(items("audience").first()).toContainText("1280 x 720")
})

test("Mirrors a screen to more displays", async () => {
    await choose("Arrangement", "Mirrored")
    await expect(boxes()).toHaveText(["Left Projector", "Right Projector"])
    await expect.poll(visibleAt).toEqual([3000, 5000])
    await fill(field("Outputs"), 4)
    await expect(boxes()).toHaveText(["Left Projector", "Right Projector", "Stage TV", "Placeholder - 1"])
    await expect.poll(visibleAt).toEqual([3000, 5000, 7000])
    await screenshot("screens-mirror")
    await capture("out-mirror")

    // the last one is not needed anymore
    await fill(field("Outputs"), 2)
    await expect.poll(visibleAt).toEqual([3000, 5000])
})

test("Shows the color of the screen", async () => {
    await settingsWindow().locator(".title .color button, .title .color [role=checkbox]").first().click()
    await main.evaluate(() => null)
    await screenshot("screens-title")
})

test("Splits the picture over a grid", async () => {
    await choose("Arrangement", "Grouped")
    await expect(items("audience").first()).toContainText("2560 x 720")
    await fill(field("Rows"), 2)
    await expect(items("audience").first()).toContainText("2560 x 1440")
    await expect(boxes()).toHaveCount(4)
    await screenshot("screens-grouped")
    await capture("out-grouped")
    await fill(field("Rows"), 1)
})

test("Blends the edges of projectors", async () => {
    await choose("Arrangement", "Edge Blend")
    await expect(items("audience").first()).toContainText("2360 x 720")
    await settingsWindow().getByTestId("screen_outputs").locator(".overlap").click()
    await expect(details()).toContainText("Edge Blend")
    await fill(field("Overlap"), 300)
    await expect(items("audience").first()).toContainText("2260 x 720")
    await screenshot("screens-blend")
    await capture("out-blend")
})

test("Adjusts one output", async () => {
    await boxes()
        .last()
        .click({ position: { x: 130, y: 60 } })
    await details().getByRole("tab", { name: "Color" }).click()
    await details().locator("[role=checkbox], .checkfield, button").filter({ hasText: "Adjust color" }).first().click()
    await fill(field("Red"), 0.5)
    await screenshot("screens-color")

    await details().getByRole("tab", { name: "Corner Pin" }).click()
    await details().locator("[role=checkbox], .checkfield, button").filter({ hasText: "Use corner pin" }).first().click()
    await fill(details().locator(".textfield", { hasText: "ΔX" }).locator("input").first(), -200)
    await screenshot("screens-corners")
    await capture("out-corners")

    const second = await Promise.all(app.windows().map((w) => (w === main || !w.url().includes("index.html") ? "" : w.evaluate(() => (document.querySelector(".part") as HTMLElement)?.style.transform || "").catch(() => ""))))
    expect(second.filter((a) => a.startsWith("matrix3d"))).toHaveLength(1)
    await expect(details().getByRole("tab", { name: "Alpha Key" })).toBeDisabled()
})

test("Goes back to a single screen", async () => {
    await choose("Arrangement", "Single")
    await expect(boxes()).toHaveText(["Left Projector"])
    await expect.poll(visibleAt).toEqual([3000])
    expect(await outputWindows()).toHaveLength(1)
})

test("Adds screens from the menu", async () => {
    await add("audience", "Right Projector")
    await expect(items("audience")).toHaveCount(2)
    // the audience screens are on
    await expect.poll(visibleAt).toEqual([3000, 5000])

    await add("audience", "Placeholder")
    await expect(boxes()).toHaveText(["Placeholder - 1"])
    await add("stage", "Stage TV")
    await expect(items("stage")).toHaveCount(1)
    await expect.poll(visibleAt).toEqual([3000, 5000])
    await settingsWindow().getByTestId("screens_stage").locator("[role=switch]").click()
    await expect.poll(visibleAt).toEqual([3000, 5000, 7000])

    await add("audience", "NDI")
    await expect(details()).toContainText("NDI")
    await expect(details().getByRole("tab", { name: "Alpha Key" })).toBeEnabled()
    await screenshot("screens-ndi")

    await add("audience", "Edge Blend")
    await expect(boxes()).toHaveCount(2)
    await expect(settingsWindow()).toContainText("not enough free displays")
})

test("Renames, turns off and deletes by right-clicking", async () => {
    const count = await items("audience").count()
    const menu = () => main.getByTestId("screen_menu")
    await items("audience").last().click({ button: "right" })
    await screenshot("screens-menu")
    await menu().getByRole("menuitem", { name: "Rename" }).click()
    await main.keyboard.type("Zoo screen")
    await main.keyboard.press("Enter")
    await expect(items("audience").filter({ hasText: "Zoo screen" })).toHaveCount(1)

    const zoo = items("audience").filter({ hasText: "Zoo screen" })
    await zoo.click({ button: "right" })
    await menu().getByRole("menuitem", { name: "Turn off" }).click()
    await expect(zoo).toContainText("Off")
    await zoo.click({ button: "right" })
    await menu().getByRole("menuitem", { name: "Delete" }).click()
    await expect(items("audience")).toHaveCount(count - 1)
    await expect(settingsWindow()).toContainText("Screen Configuration")
})

test("Identifies the displays", async () => {
    await settingsWindow().locator(".identify button").first().click()
    const page = () => app.windows().filter((w) => w.url().includes("identify"))
    await expect.poll(() => page().length).toBeGreaterThan(1)
    await expect
        .poll(async () =>
            (
                await Promise.all(
                    page().map((w) =>
                        w
                            .locator("body")
                            .innerText()
                            .catch(() => "")
                    )
                )
            ).join()
        )
        .toContain("1280 x 720 (16:9)")
})
