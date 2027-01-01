import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// The slider below the slides that changes how big they are.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.SLIDE_SIZE_SCREENSHOTS || ""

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
    await delay(1_200)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

const slider = () => main.getByTestId("slide_size").locator("input")
const slide = (index: number) => main.locator(".grid > .main").nth(index)

/** how many slides there are in the first row */
const inRow = () => main.locator(".grid > .main").evaluateAll((slides) => slides.filter((a) => (a as HTMLElement).offsetTop === (slides[0] as HTMLElement).offsetTop).length)

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Slide Size Test")
    await main.getByText("Quick Lyrics").click()
    const lyrics = Array.from({ length: 12 }, (_, i) => `[Verse]\nslide text number ${i + 1}`).join("\n\n")
    await main.getByPlaceholder("[Verse]").fill(lyrics)
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(slide(11)).toBeVisible()
    // it covers the slider while it fades out
    await expect(main.locator(".popup")).toHaveCount(0)
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("Dragging to the right makes the slides bigger", async () => {
    await expect.poll(inRow).toBe(4)
    await screenshot("normal")

    await slider().fill("10")
    await expect.poll(inRow).toBe(2)
    await screenshot("big")

    await slider().fill("2")
    await expect.poll(inRow).toBe(10)
    await screenshot("small")

    // with the mouse
    const box = (await slider().boundingBox())!
    await main.mouse.move(box.x + 3, box.y + box.height / 2)
    await main.mouse.down()
    await main.mouse.move(box.x + box.width - 2, box.y + box.height / 2, { steps: 8 })
    await main.mouse.up()
    await expect.poll(inRow).toBe(2)
})

test("It fits on one row with the transitions", async () => {
    const middle = async (selector: string) => {
        const box = (await main.locator(selector).boundingBox())!
        return box.y + box.height / 2
    }
    const isOneRow = async () => Math.abs((await middle("[data-testid=slide_size]")) - (await middle(".transitionBar .targets"))) < 3
    expect(await isOneRow()).toBe(true)

    // the width of a MacBook Air
    const resize = (width: number) => app.evaluate(({ BrowserWindow }, width) => BrowserWindow.getAllWindows().forEach((a) => a.webContents.getURL().includes("index.html") && a.getTitle() !== "Output" && a.setContentSize(width, 860)), width)
    const width = await main.evaluate(() => window.innerWidth)
    await resize(1440)
    await expect.poll(() => main.evaluate(() => window.innerWidth)).toBe(1440)
    await delay(300)
    expect(await isOneRow()).toBe(true)
    await resize(width)
})

test("Arrow keys still change slide after using the slider", async () => {
    await slide(0).click()
    await expect(slide(0)).toHaveClass(/active/)
    await slider().click()
    const size = await slider().inputValue()
    await main.keyboard.press("ArrowRight")
    await expect(slide(1)).toHaveClass(/active/)
    expect(await slider().inputValue()).toBe(size)
})

test("It follows the zoom shortcut, and is only where it does something", async () => {
    await slider().fill("8")
    await slide(0).hover()
    await main.keyboard.down("Control")
    await main.mouse.wheel(0, 100)
    await main.keyboard.up("Control")
    await expect(slider()).toHaveValue("7")

    await main.locator(".top").getByText("Bibles", { exact: true }).click()
    await expect(main.getByTestId("transition_bar")).toBeVisible()
    await expect(slider()).toHaveCount(0)
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await expect(slider()).toBeVisible()
})

test("The size is kept after a restart", async () => {
    await slider().fill("9")
    await main.keyboard.press("Control+s")
    await delay(2_000)
    await quit()
    await launch()
    await expect(slider()).toHaveValue("9", { timeout: 30_000 })
    await expect.poll(inRow).toBe(3)
})
