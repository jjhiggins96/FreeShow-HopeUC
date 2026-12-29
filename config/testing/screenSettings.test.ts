import fs from "fs"
import path from "path"
import { expect, test, type Locator, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Settings > Screens, with several pretend displays.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.SETTINGS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]

const clickMenu = (id: string) => app.evaluate(({ BrowserWindow }, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data })), id)

const settingsWindow = () => main.getByTestId("settings_window")
const row = (title: string) => settingsWindow().locator(".settingsRow", { hasText: title })
const toggle = (title: string) => row(title).locator("[role=switch]")
const page = () => settingsWindow().getByTestId("screens_page")
const openPage = () => clickMenu("settings:display_settings")

type ScreenWindow = { title: string; visible: boolean; onTop: boolean }
const screenWindows = () =>
    app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
            .filter((w) => w.webContents.getURL().includes("index.html") && w.getTitle() !== "Hope UC Studio")
            .map((w) => ({ title: w.getTitle(), visible: w.isVisible(), onTop: w.isAlwaysOnTop() }))
    ) as Promise<ScreenWindow[]>
const visible = async () => (await screenWindows()).filter((a) => a.visible).length
const screens = () => app.windows().filter((w) => w !== main && w.url().includes("index.html"))
const countOnScreens = async (selector: string) => (await Promise.all(screens().map((w) => w.locator(selector).count()))).reduce((a, b) => a + b, 0)
/** is the background color of the slide on a screen */
const isBlue = async () => (await Promise.all(screens().map((w) => w.evaluate(() => [...document.querySelectorAll("*")].some((a) => getComputedStyle(a).backgroundColor === "rgb(0, 0, 255)"))))).some(Boolean)
const textOnScreens = async () => (await Promise.all(screens().map((w) => w.locator("body").innerText()))).join()

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(800)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: folders[0].name }
    })
    await app.evaluate(async ({ dialog, screen }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        // the app is on the first one
        const display = screen.getPrimaryDisplay()
        const make = (id: number, label: string, x: number, width = 1280, height = 720) => ({ ...display, id, label, internal: id === 1, scaleFactor: 1, displayFrequency: 60, bounds: { x, y: 0, width, height }, workArea: { x, y: 0, width, height }, size: { width, height }, workAreaSize: { width, height } })
        const list = [make(1, "Built-in Display", 0, 1400, 900), make(2, "Projector", 3000), make(3, "Stage TV", 5000)]
        screen.getAllDisplays = () => list
    }, folders[1].name)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)
}

async function addScreen(group: "audience" | "stage", name: string) {
    await settingsWindow().getByTestId(`screens_${group}`).locator(".header button").last().click()
    await main.getByTestId("screen_menu").getByRole("menuitem", { name }).click()
}

test.beforeAll(async () => {
    await launch()
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    // first time setup
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
    await expect(main.locator(".popup")).toHaveCount(0)

    await clickMenu("new_event")
    await clickMenu("new_song")
    await main.locator(".popup").getByPlaceholder("[Verse]").fill("Title=Color Song\n\n[Verse]\nfirst slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".popup")).toHaveCount(0)

    await clickMenu("edit_layouts")
    await main.getByText("New layout").first().click()
    await delay(300)
    await clickMenu("show")
})

test.afterAll(async () => {
    await app?.evaluate(({ app: a }) => a.exit()).catch(() => null)
})

test("Has the settings of all screens, and opens the rest", async () => {
    await openPage()
    await expect(page().locator(".settingsRow .title")).toHaveText(["Automatically enable screens at launch", "Show performance statistics on screen", "Ignore Background Colors", "Show Keynote and PowerPoint", "Hide cursor in output", "Hardware acceleration"])
    for (const title of ["Automatically", "statistics", "Ignore", "Keynote"]) await expect(toggle(title)).toHaveAttribute("aria-checked", "false")
    await expect(toggle("Hardware")).toHaveAttribute("aria-checked", "true")
    await screenshot("screens-page")

    // options of each screen
    await settingsWindow().getByRole("button", { name: "Screen Options…" }).click()
    await expect(settingsWindow().locator("h2")).toHaveText("Screen Options")
    await expect(settingsWindow().getByText("Always on top")).toBeVisible()
    await expect(settingsWindow().getByText("New screen")).toBeVisible()
    await screenshot("screen-options")
    await settingsWindow().locator(".title button").first().click()
    await expect(page()).toBeVisible()

    // another page and back
    await settingsWindow().getByRole("button", { name: "Screen Options…" }).click()
    await settingsWindow().locator(".settingsTabs button", { hasText: "Audio" }).click()
    await expect(settingsWindow().locator("h2")).toHaveText("Audio")
    await settingsWindow().locator(".settingsTabs button", { hasText: "Screens" }).click()
    await expect(page()).toBeVisible()

    await settingsWindow().getByRole("button", { name: "Configure Screens…" }).click()
    await expect(settingsWindow().getByTestId("screens_audience")).toBeVisible()
    // the gear goes to the options of the screen
    await settingsWindow().locator("[data-title='More screen settings']").click()
    await expect(settingsWindow().locator("h2")).toHaveText("Screen Options")
})

test("Shows the statistics on every display", async () => {
    await clickMenu("configure_screens")
    const output = settingsWindow().locator(".textfield", { hasText: "Output" }).first()
    await output.click()
    await output.locator("li", { hasText: "Projector" }).first().click()
    await addScreen("stage", "Stage TV")
    await settingsWindow().getByTestId("screens_audience").locator("[role=switch]").click()
    await settingsWindow().getByTestId("screens_stage").locator("[role=switch]").click()
    await expect.poll(visible).toBe(2)
    await delay(2500)
    expect(await countOnScreens("[data-testid=output_stats]")).toBe(0)

    await openPage()
    await toggle("statistics").click()
    await expect.poll(() => countOnScreens("[data-testid=output_stats]")).toBe(2)
    for (const screen of screens()) await expect(screen.getByTestId("output_stats")).toContainText(/\d+ FPS\s*Graphics memory: [\d.]+ [MG]B/)
    if (SCREENSHOTS) await screens()[0].screenshot({ path: `${SCREENSHOTS}/stats.png` })
    await screenshot("screens-page-on")

    await toggle("statistics").click()
    await expect.poll(() => countOnScreens("[data-testid=output_stats]")).toBe(0)
})

test("Lets other apps show over the screens", async () => {
    await clickMenu("show")
    await openPage()
    const onTop = async () => (await screenWindows()).filter((a) => a.visible).map((a) => a.onTop)
    await expect.poll(onTop).toEqual([true, true])
    await toggle("Keynote").click()
    await expect(toggle("Keynote")).toHaveAttribute("aria-checked", "true")
    await expect.poll(onTop).toEqual([false, false])

    // a new screen does the same
    await clickMenu("configure_screens")
    await addScreen("audience", "Placeholder")
    await openPage()
    await expect(toggle("Keynote")).toHaveAttribute("aria-checked", "true")

    await toggle("Keynote").click()
    await expect.poll(onTop).toEqual([true, true])
})

test("Enables audience and stage screens at launch", async () => {
    await openPage()
    await toggle("Automatically").click()
    await clickMenu("save")
    await delay(2000)
    const electronProcess = app.process()
    await Promise.race([app.evaluate(({ app: a }) => a.exit()).catch(() => null), delay(3000)])
    electronProcess.kill("SIGKILL")
    await delay(500)

    // for the next test: a slide with a background color
    const files = fs.readdirSync(folders[1].name, { recursive: true }) as string[]
    const file = path.join(
        folders[1].name,
        files.find((a) => a.endsWith("Color Song.show"))!
    )
    const [id, show] = JSON.parse(fs.readFileSync(file, "utf8"))
    Object.values(show.slides).forEach((a: any) => (a.settings = { ...a.settings, color: "#0000ff" }))
    show.settings.template = null // would replace the color
    fs.writeFileSync(file, JSON.stringify([id, show]))

    await launch()
    await expect.poll(visible, { timeout: 25_000 }).toBe(2)
})

test("Ignores the background colors of slides", async () => {
    await main.locator(".grid > .main").first().click()
    await expect.poll(textOnScreens).toContain("first slide text")
    await expect.poll(isBlue).toBe(true)

    await openPage()
    await toggle("Ignore").click()
    await expect.poll(isBlue).toBe(false)
    expect(await textOnScreens()).toContain("first slide text")

    await toggle("Ignore").click()
    await expect.poll(isBlue).toBe(true)
})
