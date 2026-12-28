import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// The transition bar below the slides: how slides change, and how fast.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.TRANSITION_SCREENSHOTS || ""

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

const bar = () => main.getByTestId("transition_bar")
const option = (name: string) => bar().getByRole("button", { name, exact: true })
const slide = (index: number) => main.locator(".grid > .main").nth(index)
const setSpeed = (seconds: string) => bar().locator("input[type=range]").fill(seconds)

/** the actual output window, not the preview in the main window */
const screen = () => app.windows().find((w) => w !== main && w.url().includes("index.html"))!

/** how much is seen of each slide on the screen, from 0 to 1 */
const visible = () =>
    screen().evaluate(() =>
        ["first slide text", "second slide text"].map((words) => {
            const lines = [...document.querySelectorAll<HTMLElement>("body *")].filter((a) => !a.children.length && a.textContent?.includes(words))
            const opacities = lines.map((line) => {
                let opacity = 1
                for (let elem: HTMLElement | null = line; elem; elem = elem.parentElement) {
                    const style = getComputedStyle(elem)
                    opacity *= style.visibility === "hidden" ? 0 : Number(style.opacity)
                }
                return opacity
            })
            return Math.max(0, ...opacities)
        })
    )

/** changes slide, and measures how the words changed on the screen */
async function changeTo(index: number) {
    const samples: { time: number; seen: number[] }[] = []
    const start = performance.now()
    await slide(index).click()
    while (performance.now() - start < 4_000) {
        samples.push({ time: performance.now() - start, seen: await visible() })
        await delay(5)
    }

    const next = samples.map((a) => a.seen[index])
    const previous = samples.map((a) => a.seen[1 - index])
    expect(next.at(-1)).toBe(1)
    expect(previous.at(-1)).toBe(0)

    const started = samples.findIndex((a) => a.seen[1 - index] < 0.99)
    const done = samples.findIndex((a, i) => i >= started && a.seen[index] > 0.99 && a.seen[1 - index] < 0.01)
    return {
        duration: samples[done].time - samples[started].time,
        // how much was seen of the previous words when the next started to show
        overlap: previous[next.findIndex((a, i) => i >= started && a > 0.01)],
        partly: samples.filter((a) => a.seen.some((value) => value > 0.05 && value < 0.95)).length
    }
}

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Transition Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(2)
    await slide(0).click()
    // the screen window can open a little after the main window
    await expect.poll(() => !!screen(), { timeout: 30_000 }).toBe(true)
    await expect.poll(() => screen().locator("body").innerText()).toContain("first slide text")
    // the screen draws just once a second while its window is hidden
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((a) => a.isVisible() || a.showInactive()))
    await delay(1_500)
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("The chosen type and speed are used on the screens", async () => {
    await expect(option("Words")).toHaveClass(/isActive/)
    await expect(option("Fade")).toHaveClass(/isActive/)
    await expect(bar()).toContainText("0.5 s")

    await setSpeed("2")
    await expect(bar()).toContainText("2 s")
    const fade = await changeTo(1)
    await option("Dissolve").click()
    await expect(option("Dissolve")).toHaveClass(/isActive/)
    await expect(bar()).toContainText("2 s")
    const dissolve = await changeTo(0)
    await setSpeed("0.3")
    const fast = await changeTo(1)
    await option("Cut").click()
    await expect(bar().locator("input[type=range]")).toBeDisabled()
    const cut = await changeTo(0)

    expect(dissolve.duration).toBeGreaterThan(1_600)
    expect(dissolve.duration).toBeLessThan(2_600)
    expect(fast.duration).toBeLessThan(800)
    expect(cut.partly).toBe(0)
    // a dissolve blends the two, a fade starts to remove the previous first
    expect(dissolve.overlap).toBeGreaterThan(0.85)
    expect(fade.overlap).toBeLessThan(0.7)
})

test("Arrow keys still change slide after using the bar", async () => {
    await option("Dissolve").click()
    const range = bar().locator("input[type=range]")
    await range.click()
    const speed = await range.inputValue()
    await main.keyboard.press("ArrowRight")
    await expect.poll(() => screen().locator("body").innerText()).toContain("second slide text")
    expect(await range.inputValue()).toBe(speed)
})

test("Backgrounds have their own, and the rest are one click away", async () => {
    await setSpeed("0.7")
    await screenshot("transition-bar")

    await option("Backgrounds").click()
    await expect(bar()).toContainText("0.8 s")
    await expect(option("Dissolve")).toHaveClass(/isActive/)
    await expect(option("Fade")).toHaveCount(0)
    await option("Cut").click()

    await option("Words").click()
    await expect(option("Dissolve")).toHaveClass(/isActive/)

    // changes everything, not just the selected slide
    await slide(0).click({ modifiers: ["Control"] })
    await option("More…").click()
    await expect(main.locator(".popup")).not.toContainText("current slide")
    await screenshot("more-transitions")
    await main.locator(".popup .types").getByText("Blur").click()
    await main.keyboard.press("Escape")
    await expect(option("Blur")).toHaveClass(/isActive/)
    await expect(bar()).toContainText("0.7 s")
})

test("A new background speed is used right away", async () => {
    await main.locator(".drawer #shows").click()
    await main.getByTestId("library_media").click()
    await main.getByTestId("media_bin_drop_zone").getByText("Media bin", { exact: true }).click()

    const images = ["firstImage.webp", "secondImage.webp"].map((name) => path.join(dataFolder, name))
    images.forEach((image) => fs.copyFileSync(path.join(process.cwd(), "public/import-logos/freeshow.webp"), image))
    await main.evaluate(() => {
        const input = document.createElement("input")
        Object.assign(input, { id: "testFiles", type: "file", multiple: true })
        document.body.append(input)
    })
    await main.locator("#testFiles").setInputFiles(images)
    await main.evaluate(() => {
        const input = document.querySelector<HTMLInputElement>("#testFiles")!
        const dataTransfer = new DataTransfer()
        ;[...input.files!].forEach((file) => dataTransfer.items.add(file))
        document.querySelector("[data-testid=media_bin_drop_zone] .grid")!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }))
        input.remove()
    })

    const show = (name: string) => main.getByTestId("media_bin_drop_zone").locator(".selectElem", { hasText: name }).locator(".over").click()
    const onScreen = async (name: string) => (await screen().locator("body").innerHTML()).includes(name)
    /** how long the previous image stays after the next has been added */
    const change = async (from: string, to: string) => {
        await show(to)
        await expect.poll(() => onScreen(to), { intervals: [10] }).toBe(true)
        const start = performance.now()
        await expect.poll(() => onScreen(from), { intervals: [10] }).toBe(false)
        const time = performance.now() - start
        await delay(2_500)
        return time
    }

    await option("Backgrounds").click()
    await option("Dissolve").click()
    await setSpeed("2")
    await show("firstImage")
    await expect.poll(() => onScreen("firstImage")).toBe(true)
    await delay(2_500)

    expect(await change("firstImage", "secondImage")).toBeGreaterThan(1_500)
    await setSpeed("0.2")
    expect(await change("secondImage", "firstImage")).toBeLessThan(1_000)
    await option("Cut").click()
    expect(await change("firstImage", "secondImage")).toBeLessThan(500)
    await option("Words").click()
})

test("It's in service mode, on the Bibles page, and kept after a restart", async () => {
    await main.locator('.top button[data-title*="volunteers"]').click()
    await expect(main.getByText("Exit service mode")).toBeVisible()
    await expect(option("Blur")).toBeVisible()
    await screenshot("transition-service-mode")
    await main.getByText("Exit service mode").click()

    await main.locator(".top").getByText("Bibles", { exact: true }).click()
    await expect(option("Blur")).toBeVisible()
    await screenshot("transition-bibles")
    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await expect(bar()).toHaveCount(0)
    await main.locator(".top").getByText("Show", { exact: true }).click()

    await main.keyboard.press("Control+s")
    await delay(2_000)
    await quit()
    await launch()
    await expect(option("Blur")).toHaveClass(/isActive/, { timeout: 30_000 })
    await option("Backgrounds").click()
    await expect(option("Cut")).toHaveClass(/isActive/)
})
