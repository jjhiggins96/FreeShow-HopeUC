import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Choosing stage layouts in the right column (StageTool.svelte), with pretend displays.
// Requires a build: npm run build

const SCREENSHOTS = process.env.STAGE_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const storeFolder = folders[1].name

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const clickMenu = async (id: string) => (await app.browserWindow(main)).evaluate((window, data) => window.webContents.send("MAIN", { channel: "MENU", data }), id)
const tools = () => main.getByTestId("side_tools")
const tab = (name: string) => tools().locator(`.tabs button[data-title*="${name}"]`)
const layouts = () => main.getByTestId("stage_tool_layouts").locator(".main")
const layout = (name: string) => layouts().filter({ hasText: name })
async function chooseScreen(name: string) {
    const menu = main.getByTestId("stage_tool_screens")
    await menu.locator(".current").click()
    await menu.getByRole("option", { name, exact: true }).click()
    await expect(menu.locator(".current")).toHaveText(name)
}

/** what the stage screens really show */
const shownText = async () => {
    const windows = app.windows().filter((w) => w !== main && w.url().includes("index.html"))
    const texts = await Promise.all(windows.map((w) => w.locator("body").innerText()))
    return texts
        .map((a) => a.match(/(Lyrics|Speaker|Countdown) text/)?.[1] || "")
        .filter(Boolean)
        .sort()
}

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(700)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${folders[0].name}`, ...(SCREENSHOTS ? ["--force-device-scale-factor=2"] : [])],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(async ({ dialog, screen }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        dialog.showOpenDialogSync = (): any => [folder]
        // the app is on the first one
        const display = screen.getPrimaryDisplay()
        const make = (id: number, label: string, x: number, width = 1280, height = 720) => ({ ...display, id, label, internal: id === 1, scaleFactor: 1, bounds: { x, y: 0, width, height }, workArea: { x, y: 0, width, height }, size: { width, height }, workAreaSize: { width, height } })
        const displays = [make(1, "Built-in Display", 0, 1400, 900), make(2, "Stage TV", 3000), make(3, "Band TV", 5000)]
        screen.getAllDisplays = () => displays
    }, folders[2].name)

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

const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((a) => (a.isDirectory() ? files(path.join(dir, a.name)) : [path.join(dir, a.name)]))
function changeFile(name: string, change: (data: any) => void) {
    const file = [...files(storeFolder), ...files(folders[2].name)].find((a) => path.basename(a) === name)!
    const data = JSON.parse(fs.readFileSync(file, "utf8"))
    change(data)
    fs.writeFileSync(file, JSON.stringify(data))
}

test.beforeAll(async () => {
    await launch()
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Stage Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(2)
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("Tells how to add a stage screen when there is none", async () => {
    await expect(tools().locator(".tabs button svg")).toHaveCount(5) // 4 tabs, and the "new" button
    await expect(tools().locator(".tabs")).toHaveText("")

    await tab("Stage layouts").click()
    await expect(tools()).toContainText("Add a stage screen")
    await screenshot("no-screens")
    await tools().getByText("Screen Configuration").click()
    await expect(main.getByTestId("settings_window")).toBeVisible()
    await main.getByTestId("settings_window").locator(".window-close").click()
})

test("Changes the layout of all stage screens, or one of them", async () => {
    // two stage screens and three layouts
    await main.keyboard.press("Control+s")
    await delay(2_000)
    await quit()
    const text = (value: string) => ({ type: "text", style: "width:1800px;height:900px;left:60px;top:90px;", align: "", lines: [{ align: "", text: [{ value, style: "font-size:200px;" }] }] })
    changeFile("stage.json", (data) => {
        Object.keys(data).forEach((id) => delete data[id])
        ;["Lyrics", "Speaker", "Countdown"].forEach((name) => (data[name.toLowerCase()] = { name, disabled: false, password: "", settings: {}, items: { a: text(`${name} text`) } }))
    })
    changeFile("settings.json", ({ outputs }) => {
        const audience: any = Object.values(outputs)[0]
        ;["Stage TV", "Band TV"].forEach((name, i) => (outputs[`stage${i}`] = { ...audience, id: `stage${i}`, name, enabled: true, active: true, placeholder: false, stageOutput: "lyrics", screen: String(i + 2), bounds: { x: i ? 5000 : 3000, y: 0, width: 1280, height: 720 }, out: {} }))
    })
    await launch()

    await expect(main.locator(".grid > .main")).toHaveCount(2, { timeout: 30_000 })
    await tab("Stage layouts").waitFor()
    if (!(await layouts().count())) await tab("Stage layouts").click()
    await expect(layouts()).toHaveCount(3)
    await expect(layout("Lyrics")).toHaveClass(/active/)
    // the screens are made a moment after the app has opened
    await expect.poll(shownText, { timeout: 20_000 }).toEqual(["Lyrics", "Lyrics"])
    await clickMenu("toggle_stage")
    await expect(main.locator("#stage_screens_button")).toHaveClass(/\bon\b/)

    // both
    await layout("Speaker").click()
    await expect.poll(shownText).toEqual(["Speaker", "Speaker"])
    await expect(layout("Speaker")).toHaveClass(/active/)
    await expect(layout("Lyrics")).not.toHaveClass(/active/)

    // one
    await chooseScreen("Band TV")
    await layout("Countdown").click()
    await expect.poll(shownText).toEqual(["Countdown", "Speaker"])
    await expect(layout("Speaker")).not.toHaveClass(/active/)
    await screenshot("one-screen")
    await chooseScreen("Stage TV")
    await expect(layout("Speaker")).toHaveClass(/active/)
    await expect(layout("Countdown")).not.toHaveClass(/active/)

    // all of the ones in use are marked
    await chooseScreen("All stage screens")
    await expect(layout("Speaker")).toHaveClass(/active/)
    await expect(layout("Countdown")).toHaveClass(/active/)
    await screenshot("all-screens")
})

test("The keyboard still changes slides after choosing a layout", async () => {
    await main.locator(".grid > .main").first().click()
    await expect(main.locator(".grid > .main").first()).toHaveClass(/active/)
    await layout("Lyrics").click()
    await main.keyboard.press("Space")
    await expect(main.locator(".grid > .main").nth(1)).toHaveClass(/active/)
    await expect.poll(shownText).toEqual(["Lyrics", "Lyrics"])
})

test("Opens the layouts to edit them", async () => {
    await tools().locator(".tabs button").last().click()
    await expect(main.getByText("New layout").first()).toBeVisible()
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await expect(layouts()).toHaveCount(3)
})
