import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { serviceOrder } from "./volunteerMode"

// Settings pages: which ones are listed, the one look & the update button in General.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.SETTINGS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const [storeFolder, dataFolder] = folders.map((a) => a.name)

async function launch() {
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
}

async function quit() {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
}

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(800) // color & dropdown transitions
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

const settingsWindow = () => main.getByTestId("settings_window")
const tab = (name: string) => main.locator(".main > button#button", { hasText: name })
const openSettings = () => main.locator(".top button[data-title*=Settings i]").click()
const languageDropdown = () => main.locator(".textfield", { hasText: "Language" })
const primaryColor = () => main.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
    await openSettings()
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("Lists the settings pages", async () => {
    await expect(main.locator(".main > button#button")).toHaveText(["General", "Screens", "Audio", "Connection", "Storage", "Profiles"])

    await tab("Screens").click()
    await expect(main.locator("h2", { hasText: "Screens" })).toBeVisible()
    await expect(main.getByText("Automatically enable screens at launch")).toBeVisible()
    await screenshot("screens")
})

test("Opens in the middle of the app", async () => {
    const box = (await settingsWindow().boundingBox())!
    // the area below the top bar
    const layer = (await settingsWindow().locator("..").boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - (layer.x + layer.width / 2))).toBeLessThan(2)
    expect(Math.abs(box.y + box.height / 2 - (layer.y + layer.height / 2))).toBeLessThan(2)
})

test("Each page starts at the top", async () => {
    const scrollTop = () =>
        settingsWindow()
            .locator(".scroll")
            .first()
            .evaluate((a) => a.scrollTop)
    await tab("General").click()
    await settingsWindow()
        .locator(".scroll")
        .first()
        .evaluate((a) => a.scrollTo(0, a.scrollHeight))
    expect(await scrollTop()).toBeGreaterThan(50)
    await tab("Storage").click()
    await expect(main.locator("h2", { hasText: "Storage" })).toBeVisible()
    expect(await scrollTop()).toBe(0)
    await tab("General").click()
    expect(await scrollTop()).toBe(0)

    // and when opened again
    await settingsWindow()
        .locator(".scroll")
        .first()
        .evaluate((a) => a.scrollTo(0, a.scrollHeight))
    await main.keyboard.press("Escape")
    await expect(settingsWindow()).toHaveCount(0)
    await openSettings()
    expect(await scrollTop()).toBe(0)
    await screenshot("opened")
})

test("Volunteer mode is turned on and off in the settings only", async () => {
    await expect(main.locator(".top button[data-title*='simple presenting screen']")).toHaveCount(0)
    await tab("General").click()
    const toggle = settingsWindow().locator("[role=switch]", { hasText: "Turn on volunteer mode" })
    await settingsWindow().getByText("To turn it off again").scrollIntoViewIfNeeded()
    await screenshot("volunteer_general")
    await toggle.click()
    await expect(settingsWindow()).toHaveCount(0)
    await expect(serviceOrder(main)).toBeVisible()
    await expect(main.locator(".top").first()).not.toContainText("volunteer")
    await screenshot("volunteer_on")

    // with the button and the keyboard shortcut
    await openSettings()
    await expect(settingsWindow()).toContainText("settings are locked")
    await expect(main.locator(".settingsTabs")).toHaveCount(0)
    await main.keyboard.press("Escape")
    await expect(settingsWindow()).toHaveCount(0)
    await main.keyboard.press("4")
    await screenshot("volunteer_off")
    await settingsWindow().getByText("Turn off volunteer mode").click()
    await expect(settingsWindow()).toHaveCount(0)
    await expect(serviceOrder(main)).toHaveCount(0)
    await openSettings()
    await expect(tab("General")).toBeVisible()
})

test("Finds a page by what is on it", async () => {
    const search = settingsWindow().getByPlaceholder("Search")
    await search.fill("backup")
    await expect(main.locator(".settingsTabs > button#button")).toHaveCount(1)
    await expect(main.locator(".settingsTabs > button#button")).toContainText("Storage")
    await search.press("Enter")
    await expect(main.locator("h2", { hasText: "Storage" })).toBeVisible()
    await screenshot("search")
    await search.fill("")
    await expect(main.locator(".settingsTabs > button#button")).toHaveCount(6)
})

test("Has no content provider to connect", async () => {
    await tab("Connection").click()
    await expect(settingsWindow().getByText("OBS Studio", { exact: true })).toBeVisible()
    await expect(main.getByText("Content provider")).toHaveCount(0)
    for (const name of ["Planning Center", "ChurchApps", "APlay", "OnStage"]) await expect(settingsWindow().getByText(name)).toHaveCount(0)
    await screenshot("connection")
})

test("The window can be moved, resized, and closed", async () => {
    const box = async () => (await settingsWindow().boundingBox())!
    const drag = async (from: { x: number; y: number }, x: number, y: number) => {
        await main.mouse.move(from.x, from.y)
        await main.mouse.down()
        await main.mouse.move(from.x + x, from.y + y, { steps: 5 })
        await main.mouse.up()
    }

    const before = await box()
    await drag({ x: before.x + 200, y: before.y + 15 }, -100, -60)
    const moved = await box()
    expect(moved.x).toBeCloseTo(before.x - 100, 0)
    expect(moved.y).toBeCloseTo(before.y - 60, 0)

    await drag({ x: moved.x + moved.width - 6, y: moved.y + moved.height - 6 }, -80, -40)
    const resized = await box()
    expect(resized.width).toBeCloseTo(moved.width - 80, 0)
    expect(resized.height).toBeCloseTo(moved.height - 40, 0)

    // stays below the top bar
    await drag({ x: resized.x + 200, y: resized.y + 15 }, 0, -2000)
    expect((await box()).y).toBeGreaterThan(30)

    // the page is still there, and the window opens in the same place
    await expect(main.locator("#leftPanel, .left").first()).toBeVisible()
    const last = await box()
    await main.keyboard.press("Escape")
    await expect(settingsWindow()).toHaveCount(0)
    await openSettings()
    expect(await box()).toEqual(last)

    // back to the start, for the other tests
    await drag({ x: last.x + 200, y: last.y + 15 }, 100, 100)
    await drag({ x: last.x + 100 + last.width - 6, y: last.y + 100 + last.height - 6 }, 80, 40)
})

test("The update button is in General only", async () => {
    await tab("Storage").click()
    await expect(main.getByText("Get the latest update")).toHaveCount(0)
    await screenshot("storage")

    await tab("General").click()
    await expect(main.getByText("Get the latest update")).toBeVisible()
    await screenshot("general")
})

test("The calendar opens from General", async () => {
    const calendar = main.locator(".settingsCalendar")
    await tab("General").click()
    await main.getByText("Open the calendar").click()
    await expect(calendar.locator(".day.today")).toBeVisible()

    // add an event
    await calendar.getByText("New calendar event").click()
    await main.locator(".popup input").first().fill("Christmas service")
    await main.locator(".popup button", { hasText: "Create" }).click()
    await expect(main.locator(".popup")).toHaveCount(0)
    await expect(calendar.locator(".day.today")).toContainText("Christmas service")
    await screenshot("calendar")

    // scheduled actions
    await calendar.getByText("Schedule action").first().click()
    await expect(calendar.locator(".day.today")).not.toContainText("Christmas service")
    await calendar.locator(".side").getByText("Calendar", { exact: true }).click()
    await expect(calendar.locator(".day.today")).toContainText("Christmas service")

    // back to the settings pages
    await calendar.locator(".title button").first().click()
    await expect(calendar).toHaveCount(0)
    await expect(languageDropdown()).toBeVisible()
})

test("Charcoal is the only look", async () => {
    await expect(main.getByText("App colors")).toHaveCount(0)
    await expect.poll(primaryColor).toBe("#292929")
    await languageDropdown().locator(".dropdown-trigger").click()
    await screenshot("dropdown")
    await main.keyboard.press("Escape")
})

test("Moves to charcoal from another look, and turns Smart off, after a restart", async () => {
    await main.keyboard.press("Control+s")
    const settingsPath = path.join(storeFolder, "settings.json")
    await expect.poll(() => fs.existsSync(settingsPath) && JSON.parse(fs.readFileSync(settingsPath, "utf8")).theme).toBe("default")
    await delay(1_000)
    await quit()

    // selected while there were other looks, and turned on while the Smart page still existed
    const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"))
    settings.theme = "light"
    // the old default screen color, and one that was chosen
    settings.outputs.default.color = "#F0008C"
    settings.outputs.chosen = { ...settings.outputs.default, name: "Chosen", color: "#00FF00", enabled: false }
    // made with the black and white look, and not changed by version 1.0.10
    settings.outputs.white = { ...settings.outputs.default, name: "White", color: "#ffffff", enabled: false }
    settings.special.screenColorsUpdated = true
    settings.ai = { ...settings.ai, enabled: true, scripture: { confidence: "ask" } }
    fs.writeFileSync(settingsPath, JSON.stringify(settings))
    const themesPath = path.join(storeFolder, "themes.json")
    const themes = fs.existsSync(themesPath) ? JSON.parse(fs.readFileSync(themesPath, "utf8")) : {}
    const light = { name: "light", default: true, font: { family: "", size: "1em" }, colors: { primary: "#DADDE2", text: "#333748", secondary: "#F0008C" } }
    fs.writeFileSync(themesPath, JSON.stringify({ ...themes, default: { ...light, name: "default" }, light }))

    await launch()
    await main.locator(".top").first().waitFor({ timeout: 30_000 })
    await delay(1_000)
    await expect.poll(primaryColor).toBe("#292929")
    await openSettings()
    await expect(languageDropdown()).toBeVisible()
    await expect(main.locator(".speech-widget")).toHaveCount(0)
    await screenshot("restarted")

    await main.keyboard.press("Control+s")
    const savedColors = () => {
        const { outputs } = JSON.parse(fs.readFileSync(settingsPath, "utf8"))
        return [outputs.default?.color, outputs.white?.color, outputs.chosen?.color]
    }
    await expect.poll(savedColors).toEqual(["#FF8A1F", "#FF8A1F", "#00FF00"])
})

test("A connected content provider can still be disconnected", async () => {
    await quit()

    // connected before the content providers were hidden (not synced on startup, as the account is not real)
    const edit = (name: string, change: (data: any) => void) => {
        const filePath = path.join(storeFolder, name + ".json")
        const data = fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) : {}
        change(data)
        fs.writeFileSync(filePath, JSON.stringify(data))
    }
    const access = { access_token: "test", refresh_token: "test", created_at: Math.floor(Date.now() / 1000), expires_in: 7200, scope: "services" }
    edit("ACCESS", (a) => (a.contentProviders = { planningcenter: { services: access } }))
    edit("settings", (a) => (a.contentProviderData = { planningcenter: { autoSync: false } }))

    await launch()
    await main.locator(".top").first().waitFor({ timeout: 30_000 })
    await openSettings()
    await tab("Connection").click()
    await expect(settingsWindow().getByText("Content Provider: Planning Center")).toBeVisible()
    await screenshot("connected_provider")
    await settingsWindow().getByText("Disconnect from Planning Center").click()
    await expect(settingsWindow().getByText("Planning Center")).toHaveCount(0)
    await expect(settingsWindow().getByText("OBS Studio", { exact: true })).toBeVisible()

    // still gone after a restart
    await quit()
    await launch()
    await main.locator(".top").first().waitFor({ timeout: 30_000 })
    await openSettings()
    await tab("Connection").click()
    await expect(settingsWindow().getByText("OBS Studio", { exact: true })).toBeVisible()
    await delay(1_000)
    await expect(settingsWindow().getByText("Planning Center")).toHaveCount(0)
})
