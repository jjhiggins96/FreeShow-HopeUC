import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Settings pages: which ones are listed, the theme dropdown & the update button in General.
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

const tab = (name: string) => main.locator(".main > button#button", { hasText: name })
const openSettings = () => main.locator(".top button[data-title*=Settings i]").click()
const themeDropdown = () => main.locator(".textfield", { hasText: "Theme" })
const primaryColor = () => main.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))

async function selectTheme(name: string) {
    await themeDropdown().locator(".dropdown-trigger").click()
    await main.locator("li[role=option]", { hasText: name }).click()
}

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
    await expect(main.locator(".main > button#button")).toHaveText(["General", "Screens", "Looks", "Styles", "Audio", "Connection", "Storage", "Profiles", "Other"])

    await tab("Screens").click()
    await expect(main.locator("h2", { hasText: "Screens" })).toBeVisible()
    await expect(main.getByText("New screen")).toBeVisible()
    await screenshot("screens")
})

test("The update button is in General only", async () => {
    await tab("Other").click()
    await expect(main.getByText("Get the latest update")).toHaveCount(0)
    await screenshot("other")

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

    // another page closes it
    await tab("General").click()
    await expect(calendar).toHaveCount(0)
    await expect(themeDropdown()).toBeVisible()
})

test("Changes theme from the dropdown", async () => {
    await themeDropdown().locator(".dropdown-trigger").click()
    await expect(main.locator("li[role=option]")).toHaveText(["Hope UC (black and white)", "Blue", "Charcoal", "Light"])
    await screenshot("themes")
    await main.keyboard.press("Escape")
    await themeDropdown().locator(".dropdown-trigger").click({ trial: true })

    const colors = { Light: "#DADDE2", Charcoal: "#292929", "Hope UC": "#141414", Blue: "#323743" }
    for (const [name, color] of Object.entries(colors)) {
        await selectTheme(name)
        await expect.poll(primaryColor).toBe(color)
        await screenshot(`theme-${name}`)
    }
})

test("Keeps the theme, and turns Smart off, after a restart", async () => {
    await main.keyboard.press("Control+s")
    const settingsPath = path.join(storeFolder, "settings.json")
    await expect.poll(() => fs.existsSync(settingsPath) && JSON.parse(fs.readFileSync(settingsPath, "utf8")).theme).toBe("blue")
    await delay(1_000)
    await quit()

    // turned on while the Smart page still existed
    const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"))
    settings.ai = { ...settings.ai, enabled: true, scripture: { confidence: "ask" } }
    fs.writeFileSync(settingsPath, JSON.stringify(settings))

    await launch()
    await main.locator(".top").first().waitFor({ timeout: 30_000 })
    await expect.poll(primaryColor).toBe("#323743")
    await openSettings()
    await expect(themeDropdown()).toContainText("Blue")
    await expect(main.locator(".speech-widget")).toHaveCount(0)
    await screenshot("restarted")
})
