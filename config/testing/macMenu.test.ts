import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { serviceOrder, turnOnVolunteerMode } from "./volunteerMode"

// The macOS menu bar (menuTemplate.ts & menuBar.ts).
// The window is told that it runs on macOS, so this can be tested on any system.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.SETTINGS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]

const settingsTitle = () => main.locator("h2", { hasText: "General" })
const clickMenu = (id: string) => app.evaluate(({ BrowserWindow }, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data })), id)

const popup = () => main.locator(".popup")
const settingsWindow = () => main.getByTestId("settings_window")
const slides = () => main.locator(".grid > .main")
const findOutputWindow = () => app.windows().find((w) => w !== main && w.url().includes("index.html"))
const textOnScreens = async () => (await Promise.all(app.windows().map((w) => (w === main || !w.url().includes("index.html") ? "" : w.locator("body").innerText())))).join()
const outputSizes = () =>
    app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
            .filter((w) => w.webContents.getURL().includes("index.html") && w.getTitle() !== "Hope UC Studio")
            .map((w) => w.getContentSize()[0])
    )

/** what the menu bar is made from (the menu itself is only made on macOS, see menuTemplate.test.ts) */
const menuState = () => app.evaluate(() => (globalThis as any).menuBarState)

async function closePopup() {
    await popup().locator(".popup-close").click()
    await expect(popup()).toHaveCount(0)
}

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
    await app.evaluate(async ({ dialog, ipcMain }, folder) => {
        ipcMain.on("MAIN", (_e, msg) => msg.channel === "MENU_BAR" && ((globalThis as any).menuBarState = msg.data))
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
    await clickMenu("settings")
    await delay(500)
    await expect(settingsTitle()).toHaveCount(0)

    // first time setup
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
})

test("Tells the menu bar about the app", async () => {
    await expect.poll(menuState).toMatchObject({ audienceOn: false, stageOn: false, previewFirst: false, stageScreens: [], looks: [{ id: "default", name: "Default" }], activeLook: "default" })
})

test("Makes an event, a song and a presentation", async () => {
    await clickMenu("new_event")
    await clickMenu("new_song")
    await expect(popup().getByPlaceholder("[Verse]")).toBeVisible()
    await popup().getByPlaceholder("[Verse]").fill("Title=Menu Song\n\n[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(slides()).toHaveCount(2)
    await expect(popup()).toHaveCount(0)

    await clickMenu("new_presentation")
    await expect(popup()).toContainText("Presentations")
    await screenshot("mac-new-presentation")
    await closePopup()
})

test("Moves between slides and pages", async () => {
    await expect.poll(() => findOutputWindow(), { timeout: 20_000 }).toBeTruthy()
    const live = findOutputWindow()!.locator("body")

    await clickMenu("next_slide")
    await expect(live).toContainText("first slide text")
    await clickMenu("next_slide")
    await expect(live).toContainText("second slide text")
    await clickMenu("previous_slide")
    await expect(live).toContainText("first slide text")
    await clickMenu("clear_all")
    await expect(live).not.toContainText("slide text")

    await clickMenu("bible")
    await expect(main.locator(".biblesPage")).toBeVisible()
    await clickMenu("edit")
    await expect(main.locator(".editArea").first()).toBeVisible()
    await clickMenu("show")
    await expect(slides()).toHaveCount(2)

    await clickMenu("adjust_timing")
    await expect(popup()).toBeVisible()
    await closePopup()
})

test("Settings, the update and the calendar", async () => {
    // opened from the menu bar only
    await expect(main.locator("#media_bin_button")).toBeVisible()
    await expect(main.locator(".top button[data-title*='Settings' i]")).toHaveCount(0)

    await clickMenu("settings")
    await expect(settingsTitle()).toBeVisible()
    await expect(main.getByText("Get the latest update")).toHaveCount(0)
    await expect(main.getByText("Open the calendar")).toBeVisible()
    await screenshot("mac-settings")

    await clickMenu("update")
    await expect(popup()).toContainText("Updates only work in the downloaded Mac app.")
    await screenshot("mac-update")
    await closePopup()

    for (const [id, title] of Object.entries({ audio: "Audio", connection: "Connection", files: "Storage", general: "General" })) {
        await clickMenu(`settings:${id}`)
        await expect(settingsWindow().locator("h2", { hasText: title })).toBeVisible()
    }

    await clickMenu("edit_looks")
    await expect(settingsWindow().locator(".bar")).toHaveText("Looks")
    await expect(settingsWindow().getByRole("button", { name: "New look" })).toBeVisible()
    await expect(settingsWindow().getByPlaceholder("Search")).toHaveCount(0)
    await screenshot("mac-looks")
    await settingsWindow().locator(".window-close").click()
    await expect(settingsWindow()).toHaveCount(0)
})

test("The advanced settings are not listed, and ask for the PIN", async () => {
    const volunteerMode = settingsWindow().locator("[role=switch]", { hasText: "Turn on volunteer mode" })
    const enterPin = async (pin: string) => {
        await popup().locator("input").fill(pin)
        await popup().locator("input").press("Enter")
        await expect(popup()).toHaveCount(0)
    }

    await clickMenu("advanced")
    await expect(settingsWindow()).toContainText("Reset")
    await screenshot("mac-advanced")

    // set a PIN
    await clickMenu("settings:general")
    const pinInput = settingsWindow().locator(".textfield", { hasText: "Exit PIN" }).locator("input")
    await pinInput.fill("1234")
    await pinInput.blur()
    await settingsWindow().locator(".window-close").click()

    await clickMenu("advanced")
    await enterPin("1111")
    await expect(settingsWindow()).toHaveCount(0)
    await clickMenu("advanced")
    await enterPin("1234")
    await expect(settingsWindow()).toContainText("Reset")

    // volunteer mode is turned on in the general settings, and can't open the advanced settings
    await expect(volunteerMode).toHaveCount(0)
    await clickMenu("settings:general")
    await volunteerMode.click()
    await expect(settingsWindow()).toHaveCount(0)
    await expect(serviceOrder(main)).toBeVisible()
    await clickMenu("advanced")
    await expect(main.locator("body")).toContainText("Not available in volunteer mode")
    await expect(popup()).toHaveCount(0)
    await expect(settingsWindow()).toHaveCount(0)

    // the settings are locked, and only ask for the same PIN to leave
    await clickMenu("settings:files")
    await expect(settingsWindow()).toContainText("settings are locked")
    await expect(settingsTitle()).toHaveCount(0)
    await screenshot("mac-volunteer-mode-off")
    const turnOff = settingsWindow().locator("button", { hasText: "Turn off volunteer mode" })
    await turnOff.click()
    await enterPin("1111")
    await expect(serviceOrder(main)).toBeVisible()
    await turnOff.click()
    await enterPin("1234")
    await expect(serviceOrder(main)).toHaveCount(0)
    await expect(settingsWindow()).toHaveCount(0)

    await clickMenu("settings:general")
    await expect(volunteerMode).toHaveAttribute("aria-checked", "false")
    await pinInput.fill("")
    await pinInput.blur()
    await settingsWindow().locator(".window-close").click()
    await clickMenu("show")
})

test("Presenting works while the settings are open", async () => {
    await clickMenu("show")
    await clickMenu("settings:general")
    await expect(settingsTitle()).toBeVisible()
    await expect(slides()).toHaveCount(2)
    await slides()
        .first()
        .click({ position: { x: 20, y: 20 } })
    await expect.poll(textOnScreens).toContain("first slide text")
    await screenshot("mac-settings-live")

    // the arrows, also after clicking in the settings
    await main.keyboard.press("ArrowRight")
    await expect.poll(textOnScreens).toContain("second slide text")
    await settingsWindow().locator("h2").click()
    await main.keyboard.press("ArrowLeft")
    await expect.poll(textOnScreens).toContain("first slide text")

    // Escape closes the settings when they were used last, without clearing the screens
    await main.keyboard.press("Escape")
    await expect(settingsWindow()).toHaveCount(0)
    await delay(300)
    expect(await textOnScreens()).toContain("first slide text")

    // and clears the screens when the slides were used last
    await clickMenu("settings")
    await slides()
        .first()
        .click({ position: { x: 20, y: 20 } })
    await main.keyboard.press("Escape")
    await delay(300)
    if ((await textOnScreens()).includes("slide text")) await main.keyboard.press("Escape")
    await expect.poll(textOnScreens).not.toContain("slide text")
    await expect(settingsWindow()).toBeVisible()
    await settingsWindow().locator(".window-close").click()
})

test("Shortcuts run once, although macOS clicks the menu item as well", async () => {
    const previewSwitch = main.locator(".slidePreview .switch")
    await expect(previewSwitch).toHaveText("OFF")
    await main.keyboard.press("Meta+Alt+p")
    await clickMenu("preview_first")
    await delay(300)
    await expect(previewSwitch).toHaveText("ON")
    await expect.poll(async () => (await menuState()).previewFirst).toBe(true)

    // a click in the menu a bit later
    await delay(500)
    await clickMenu("preview_first")
    await expect(previewSwitch).toHaveText("OFF")

    await main.keyboard.press("Meta+,")
    // the page that was open last
    await expect(settingsTitle()).toBeVisible()
    await main.keyboard.press("Escape")
    await expect(settingsWindow()).toHaveCount(0)
    await main.keyboard.press("Meta+Control+1")
    await expect(slides()).toHaveCount(2)
    // the app is hidden by macOS
    await main.keyboard.press("Meta+h")
    await delay(300)
    await expect(popup()).toHaveCount(0)
})

// (see screens.test.ts for the window itself)
test("Opens the screen configuration", async () => {
    // a menu click right after a shortcut is ignored
    await delay(500)
    // a stage layout to show
    await clickMenu("edit_layouts")
    await main.getByText("New layout").first().click()
    await delay(300)
    await clickMenu("show")

    await main.keyboard.press("Meta+Alt+1")
    await expect(settingsWindow()).toContainText("Screen Configuration")
    const stage = settingsWindow().getByTestId("screens_stage")
    await stage.locator(".header button").last().click()
    await main.getByTestId("screen_menu").locator("button").first().click()
    await expect.poll(async () => (await menuState()).stageScreens.length).toBe(1)

    // the switch for all stage screens (a screen that covers the app is not shown)
    const stageSwitch = stage.locator("[role=switch]")
    await stageSwitch.click()
    await expect(popup()).toContainText("display")
    await closePopup()
    expect((await menuState()).stageOn).toBe(false)

    await settingsWindow().locator(".window-close").click()
    await expect(settingsWindow()).toHaveCount(0)
})

test("Only presenting works in service mode", async () => {
    await turnOnVolunteerMode(app, main)
    // no "Stage" page, only the button that turns the stage screens on/off
    await expect(main.locator(".top").first().getByRole("button", { name: "Stage", exact: true })).toHaveAttribute("id", "stage_screens_button")
    await expect(main.locator(".top").first().getByRole("button", { name: "More" })).toHaveCount(0)

    for (const id of ["edit", "stage", "configure_screens", "new_event", "update", "edit_looks"]) await clickMenu(id)
    await delay(500)
    await expect(settingsTitle()).toHaveCount(0)
    await expect(popup()).toHaveCount(0)
    await expect(main.locator("body")).toContainText("Not available in volunteer mode")
    await screenshot("mac-service-mode")

    await slides().first().click()
    await expect.poll(textOnScreens).toContain("first slide text")
    await clickMenu("next_slide")
    await expect.poll(textOnScreens).toContain("second slide text")
    await clickMenu("clear_all")
    await expect.poll(textOnScreens).not.toContain("slide text")
})
