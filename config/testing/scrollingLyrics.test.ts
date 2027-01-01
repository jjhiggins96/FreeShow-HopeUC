import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Scrolling lyrics: the whole song in a column on the screens, with the words of the live slide bright.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.LYRICS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const [storeFolder, dataFolder] = folders.map((a) => a.name)

const bar = () => main.getByTestId("transition_bar")
const option = (name: string) => bar().getByRole("button", { name, exact: true })
const slide = (index: number) => main.locator(".grid > .main").nth(index)
const screen = () => app.windows().find((w) => w !== main && w.url().includes("index.html"))!
const columns = () => screen().getByTestId("scrolling_lyrics")
const bright = () => screen().locator("[data-testid=scrolling_lyrics].visible p.bright").allInnerTexts()

async function screenshot(name: string, page = screen()) {
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

/** where the bright words start on the screen, from 0 (top) to 1 */
const brightPosition = () =>
    screen().evaluate(() => {
        const frame = document.querySelector("[data-testid=scrolling_lyrics].visible")!.getBoundingClientRect()
        const lines = [...document.querySelectorAll("[data-testid=scrolling_lyrics].visible p.bright")].map((a) => a.getBoundingClientRect())
        return (lines[0].top - frame.top) / frame.height
    })

const SONG = `[Verse 1]
Amazing grace how sweet the sound
That saved a wretch like me

[Verse 2]
I once was lost but now am found
Was blind but now I see

[Verse 3]
'Twas grace that taught my heart to fear
And grace my fears relieved

[Verse 4]
How precious did that grace appear
The hour I first believed`

test.describe.configure({ mode: "serial" })

test.beforeAll(async () => {
    app = await electron.launch({ args: [".", "--no-sandbox"], env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder } })
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
    }, dataFolder)
    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Amazing Grace")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill(SONG)
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(4)
    await slide(0).click()
    await expect.poll(() => !!screen(), { timeout: 30_000 }).toBe(true)
    await expect.poll(() => screen().locator("body").innerText()).toContain("Amazing grace")
    // the screen draws just once a second while its window is hidden
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((a) => a.isVisible() || a.showInactive()))
    await delay(1_000)
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

test("The song is in a column that scrolls to the live words", async () => {
    await expect(columns()).toHaveCount(0)
    await option("Scroll").click()
    await expect(option("Scroll")).toHaveClass(/isActive/)

    // right away, without clicking the slide again, and the words are there just once
    await expect.poll(bright).toEqual(["Amazing grace how sweet the sound", "That saved a wretch like me"])
    await expect.poll(async () => (await screen().locator("body").innerText()).match(/Amazing grace/g)?.length).toBe(1)
    await expect(columns().locator("p")).toHaveCount(8)
    await delay(800)
    const start = await brightPosition()
    expect(start).toBeCloseTo(0.24, 2)
    await screenshot("first")

    // slow, to see that it moves instead of jumping
    await bar().locator(".speed input").fill("2")
    await slide(1).click()
    await expect.poll(bright, { intervals: [20] }).toEqual(["I once was lost but now am found", "Was blind but now I see"])
    await delay(500)
    const moving = await brightPosition()
    await screenshot("moving")
    await delay(2_200)
    expect(moving).toBeGreaterThan((await brightPosition()) + 0.02)
    expect(await brightPosition()).toBeCloseTo(0.24, 2)
    await expect(columns()).toHaveCount(1)
    await screenshot("second")
    await screenshot("app", main)

    // back to the start
    await bar().locator(".speed input").fill("0.6")
    await slide(3).click()
    await delay(1_200)
    await screenshot("last")
    await slide(0).click()
    await expect.poll(bright).toContain("Amazing grace how sweet the sound")
})

test("The words go away when cleared, and come back", async () => {
    await main.keyboard.press("Escape")
    await expect(columns()).toHaveCount(0)
    expect(await screen().locator("body").innerText()).not.toContain("grace")
    await slide(2).click()
    await expect.poll(bright).toContain("And grace my fears relieved")
    await expect(columns()).toHaveCount(1)
})

test("Another transition shows the normal slide again", async () => {
    await option("Cut").click()
    await expect(columns()).toHaveCount(0)
    await expect.poll(() => screen().locator("body").innerText()).toContain("And grace my fears relieved")
    expect(await screen().locator("body").innerText()).not.toContain("Amazing grace")
    await slide(0).click()
    await expect.poll(() => screen().locator("body").innerText()).toContain("Amazing grace")
})

test("It can't be chosen for backgrounds", async () => {
    await option("Backgrounds").click()
    await expect(option("Scroll")).toHaveCount(0)
    await option("More…").click()
    await expect(main.locator(".popup .types")).not.toContainText("Scrolling lyrics")
    await main.keyboard.press("Escape")
})

test("Single line slides show many of the next lines", async () => {
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Single Lines")
    await main.getByText("Quick Lyrics").click()
    const lines = SONG.split("\n").filter((a) => a && !a.startsWith("["))
    await main.getByPlaceholder("[Verse]").fill(lines.map((a) => `[Verse]\n${a}`).join("\n\n"))
    await main.getByTestId("create.show.popup.new.show").click()
    // every song of the event is there, and this is after the first one
    await expect(main.locator(".grid > .main")).toHaveCount(4 + 8)
    await option("Words").click()
    await option("Scroll").click()
    await slide(4 + 1).click()
    await expect.poll(bright).toEqual([lines[1]])
    await delay(1_200)
    const upcoming = await screen().evaluate(() => {
        const bottom = window.innerHeight * 0.95
        return [...document.querySelectorAll("[data-testid=scrolling_lyrics].visible p.upcoming")].filter((a) => a.getBoundingClientRect().bottom < bottom).length
    })
    expect(upcoming).toBeGreaterThanOrEqual(4)
})

test("Pictures on top of visuals", async () => {
    test.skip(!SCREENSHOTS)
    test.setTimeout(80_000)
    await main.locator(".top").getByText("Visuals", { exact: true }).click()
    await main.getByText("Add ready-made clips").click()
    await expect(main.getByText("Add ready-made clips")).toHaveCount(0)
    await expect(main.getByTestId("layer_1")).toContainText("Teal Drift", { timeout: 30_000 })
    await main.getByTestId("visuals_grid").locator(".column", { hasText: "Sermon" }).click()
    await expect(screen().locator("[data-path*='Teal Drift']")).toHaveCount(1)
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await delay(2_500)
    await screenshot("visuals-app", main)
    await bar().locator(".speed input").fill("3")
    for (let i = 6; i < 10; i++) {
        await slide(i).click()
        const start = Date.now()
        while (Date.now() - start < 3_300) await screen().screenshot({ path: `${SCREENSHOTS}/frame-${i}-${String(Date.now() - start).padStart(5, "0")}.jpg`, type: "jpeg", quality: 90 })
    }
    await screenshot("visuals-last")
})
