import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import { writeFileSync } from "node:fs"
import path from "node:path"
import tmp from "tmp"

// Chords are not used: the options are hidden, but chords saved in songs are kept.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.CHORDS_SCREENSHOTS || ""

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

const editTools = () => main.locator(".editTools")
const stageTools = () => main.locator(".stageTools")
const line = (value: string, key: string) => ({ align: "", text: [{ value, style: "font-size: 100px;" }], chords: [{ id: `chord_${key}`, pos: 0, key }] })
const textbox = (value: string, key: string, enabled: boolean) => ({ type: "text", style: "left:50px;top:100px;width:1800px;height:800px;", lines: [line(value, key)], ...(enabled ? { chords: { enabled: true } } : {}) })
const slide = (group: string, item: any) => ({ group, color: "", settings: {}, notes: "", items: [item] })

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    // a song with chords, where the second slide shows them
    const show = {
        name: "Chords Test",
        category: null,
        settings: { activeLayout: "layout", template: null },
        timestamps: { created: Date.now(), modified: null, used: null },
        meta: {},
        slides: { off: slide("Verse", textbox("chords off", "G", false)), on: slide("Chorus", textbox("chords on", "D", true)) },
        layouts: { layout: { name: "Default", notes: "", slides: [{ id: "off" }, { id: "on" }] } },
        media: {}
    }
    const file = path.join(dataFolder, "Chords Test.show")
    writeFileSync(file, JSON.stringify(["chords_test", show]))
    await main.evaluate((filePath) => (window as any).api.send("MAIN", { channel: "IMPORT_FILES", data: { id: "freeshow", paths: [filePath] } }), file)
    await main.getByText("Chords Test", { exact: true }).first().dblclick({ timeout: 20_000 })
    await expect(main.locator(".grid > .main")).toHaveCount(2)
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("The Edit page has no chords, unless a textbox shows them already", async () => {
    // chords that are on are still shown
    await expect(main.locator(".grid .chord", { hasText: "D" })).toHaveCount(1)

    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await expect(main.locator(".editor").getByText("Text edit", { exact: true })).toBeVisible()
    await expect(main.locator(".editor").getByText("Chords", { exact: true })).toHaveCount(0)

    await expect(editTools().getByText("Shadow", { exact: true })).toBeVisible()
    await expect(editTools().getByText("Chords", { exact: true })).toHaveCount(0)
    await screenshot("edit")

    // the second slide
    await main.locator(".grid > .main, .slides .main").nth(1).click()
    await main.locator(".editArea .editItem").first().click()
    await expect(editTools().getByText("Chords", { exact: true }).first()).toBeVisible()
    await screenshot("edit-chords-on")

    // the options are gone once chords are turned off
    await editTools().getByText("Chords", { exact: true }).last().click({ force: true })
    await expect(editTools().getByText("Chords", { exact: true })).toHaveCount(0)
    await expect(editTools().getByText("Shadow", { exact: true })).toBeVisible()
    await expect(main.locator(".chord", { hasText: "D" })).toHaveCount(0)

    // the chords themselves are kept
    await main.locator(".editor").getByText("Text edit", { exact: true }).click()
    await expect(main.locator("textarea.edit")).toHaveValue("[Verse]\n[G]chords off\n\n[Chorus]\n[D]chords on")
})

test("Stage layouts have no chords, unless they show them already", async () => {
    const item = (chords: boolean) => ({ type: "slide_text", style: "top:100px;left:50px;width:1800px;height:400px;", align: "", ...(chords ? { chords: { enabled: true } } : {}) })
    const layout = (name: string, chords: boolean) => ({ name, disabled: false, password: "", settings: {}, items: { slide_text: item(chords) } })

    await quit()
    const file = path.join(storeFolder, "stage.json")
    writeFileSync(file, JSON.stringify({ off: layout("Without", false), on: layout("With", true) }))
    await launch()

    await main.locator(".top").getByText("More", { exact: true }).click()
    await main.getByTestId("more_menu").getByText("Stage editor", { exact: true }).click()

    await main.getByText("Without", { exact: true }).first().click()
    await main.locator(".stage_item, .item").first().click()
    await expect(stageTools().getByText("Shadow", { exact: true })).toBeVisible()
    await expect(stageTools().getByText("Chords", { exact: true })).toHaveCount(0)
    await screenshot("stage")

    await main.getByText("With", { exact: true }).first().click()
    await main.locator(".stage_item, .item").first().click()
    await expect(stageTools().getByText("Chords", { exact: true }).first()).toBeVisible()
    await screenshot("stage-chords-on")

    await stageTools().getByText("Chords", { exact: true }).last().click({ force: true })
    await expect(stageTools().getByText("Chords", { exact: true })).toHaveCount(0)
    await expect(stageTools().getByText("Shadow", { exact: true })).toBeVisible()
})
