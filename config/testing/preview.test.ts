import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { turnOnVolunteerMode } from "./volunteerMode"

// Preview mode: slides & edits should stay in the preview until "Go live" is pressed.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.PREVIEW_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
let outputWindow: Page
const folders: tmp.DirResult[] = []

function tmpFolder() {
    const folder = tmp.dirSync({ unsafeCleanup: true })
    folders.push(folder)
    return folder.name
}

async function screenshot(name: string) {
    if (SCREENSHOTS) await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: tmpFolder() }
    })

    const dataFolder = tmpFolder()
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
    }, dataFolder)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    // create a show with two slides
    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Preview Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(slides()).toHaveCount(2)

    await expect.poll(() => findOutputWindow(), { timeout: 20_000 }).toBeTruthy()
    outputWindow = findOutputWindow()!
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

const findOutputWindow = () => app.windows().find((w) => w !== main && w.url().includes("index.html"))
const slides = () => main.locator(".grid > .main")
const live = () => outputWindow.locator("body") // the actual output window, not just its mirror in the main window
const preview = () => main.getByTestId("slide_preview")
// the preview & the "Go live" button always pulse together
const pulse = async () => {
    const [screen, button] = await Promise.all([preview(), goLive()].map((a) => a.evaluate((elem) => !["none", ""].includes(getComputedStyle(elem, "::before").animationName))))
    return screen === button ? screen : `preview: ${screen}, button: ${button}`
}
const goLive = () => main.getByTestId("slide_preview_go_live")

test("Preview slides and edits before they go live", async () => {
    // without preview mode a click goes straight to the output
    await slides().nth(0).click()
    await expect(live()).toContainText("first slide text")

    await main.getByText("Preview first").click()
    await expect(goLive()).toBeDisabled()

    // a new slide is only previewed
    await slides().nth(1).click()
    await expect(preview()).toContainText("second slide text")
    await delay(1_000)
    await expect(live()).toContainText("first slide text")
    await expect(live()).not.toContainText("second slide text")
    await screenshot("staged")

    await goLive().click()
    await expect(live()).toContainText("second slide text")
    await expect(live()).not.toContainText("first slide text")
    await expect(goLive()).toBeDisabled()

    // Enter sends the previewed slide
    await slides().nth(0).click()
    await expect(preview()).toContainText("first slide text")
    await main.keyboard.press("Enter")
    await expect(live()).toContainText("first slide text")

    // the arrow keys still control what's live, and leave the preview alone
    await slides().nth(0).click()
    await main.keyboard.press("ArrowRight")
    await expect(live()).toContainText("second slide text")
    await expect(preview()).toContainText("first slide text")

    // edit the live slide
    await main.keyboard.press("ArrowLeft")
    await expect(live()).toContainText("first slide text")
    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await expect(goLive()).toHaveText(/update live/i)
    await main.locator(".editItem .edit").first().click()
    await main.keyboard.press("End")
    await main.keyboard.type(" EDITED")
    await expect(preview()).toContainText("first slide text EDITED")
    await delay(1_000)
    await expect(live()).not.toContainText("EDITED")
    await screenshot("edit")

    await goLive().click()
    await expect(live()).toContainText("first slide text EDITED")

    // service mode
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await turnOnVolunteerMode(app, main)
    await slides().nth(1).click()
    await expect(preview()).toContainText("second slide text")
    await delay(1_000)
    await expect(live()).toContainText("first slide text EDITED")
    await screenshot("service_mode")
    await goLive().click()
    await expect(live()).toContainText("second slide text")

    // quick edit, by double clicking the preview
    const quickEdit = main.locator(".popup textarea")
    await slides().nth(0).click()
    await expect(preview()).toContainText("first slide text EDITED")
    await preview().dblclick()
    await expect(quickEdit).toHaveValue("first slide text EDITED")
    await quickEdit.fill("quick edited")
    await screenshot("quick_edit")
    await main.locator(".popup").getByText("Save to preview").click()
    await expect(quickEdit).toHaveCount(0)
    await expect(preview()).toContainText("quick edited")
    await delay(1_000)
    await expect(live()).toContainText("second slide text")
    await goLive().click()
    await expect(live()).toContainText("quick edited")

    // edit the live slide with the button, and update it right away
    await slides().nth(0).click()
    await preview().locator(".tools button").first().click()
    await expect(quickEdit).toHaveValue("quick edited")
    await quickEdit.fill("typo fixed")
    await delay(500)
    await expect(live()).toContainText("quick edited")
    await main.getByTestId("quick_edit_go_live").click()
    await expect(live()).toContainText("typo fixed")
    await expect(goLive()).toBeDisabled()

    // closing discards the changes
    await slides().nth(0).click()
    await preview().dblclick()
    await quickEdit.fill("not saved")
    await main.locator(".popup .popup-close").click()
    await expect(quickEdit).toHaveCount(0)
    await expect(preview()).toContainText("typo fixed")

    // turned off: straight to the output again
    await main.getByText("Preview first").click()
    await expect(preview()).toHaveCount(0)
    await slides().nth(0).click()
    await expect(live()).toContainText("typo fixed")
})

test("The preview pulses when a slide is ready to go live", async () => {
    const setMode = async (on: boolean) => {
        if ((await preview().count()) !== (on ? 1 : 0)) await main.getByText("Preview first").click()
        await expect(preview()).toHaveCount(on ? 1 : 0)
    }
    await setMode(true)
    await expect.poll(pulse).toBe(false)

    // until it's live
    await slides().nth(1).click()
    await expect.poll(pulse).toBe(true)
    await screenshot("pulse")
    await goLive().click()
    await expect.poll(pulse).toBe(false)

    // until it's removed
    await slides().nth(0).click()
    await expect.poll(pulse).toBe(true)
    await preview().locator(".tools button").last().click()
    await expect.poll(pulse).toBe(false)

    // steady for people who don't want motion
    await slides().nth(0).click()
    await main.emulateMedia({ reducedMotion: "reduce" })
    await expect.poll(pulse).toBe(false)
    expect(await preview().evaluate((elem) => getComputedStyle(elem, "::before").opacity)).toBe("1")
    await main.emulateMedia({ reducedMotion: null })
    await expect.poll(pulse).toBe(true)

    // only in the preview, never in the output window
    expect(await main.evaluate(() => document.querySelectorAll(".ready").length)).toBe(2)
    expect(await outputWindow.evaluate(() => document.querySelectorAll(".ready, [data-testid='slide_preview']").length)).toBe(0)
    await setMode(false)
})
