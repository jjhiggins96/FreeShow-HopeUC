import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { serviceOrder, turnOnVolunteerMode } from "./volunteerMode"

// Every song of the event is there when the app starts in volunteer mode.
// Requires a build: npm run build

const SONGS = ["First Song", "Second Song", "Third Song", "Fourth Song"]

let app: ElectronApplication | null = null
let main: Page
const folders = [1, 2, 3].map(() => tmp.dirSync({ unsafeCleanup: true }))
const [storeFolder, userDataFolder, dataFolder] = folders.map((a) => a.name)

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${userDataFolder}`],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        dialog.showOpenDialogSync = (): any => [folder]
    }, dataFolder)
    await expect.poll(() => app!.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app!.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(10_000)
}

async function saveAndClose() {
    await main.keyboard.press("Control+s")
    await main.waitForTimeout(2_000)
    await close()
}

async function close() {
    if (!app) return
    const electronProcess = app.process()
    await Promise.race([app.close(), new Promise((resolve) => setTimeout(resolve, 5_000))]).catch(() => {})
    if (!electronProcess.killed) electronProcess.kill("SIGKILL")
    await new Promise((resolve) => setTimeout(resolve, 500))
    app = null
}

const createShow = (name: string) => ({
    name,
    category: "song",
    private: false,
    settings: { activeLayout: "default", template: null },
    timestamps: { created: Date.now(), modified: null, used: null },
    meta: {},
    slides: { one: { group: "Verse", color: null, settings: {}, notes: "", items: [{ style: "top:120px;left:50px;height:840px;width:1820px;", lines: [{ align: "", text: [{ value: `${name} words`, style: "" }] }] }] } },
    layouts: { default: { name: "Default", notes: "", slides: [{ id: "one" }] } },
    media: {}
})

/** an event with songs, that is the last used one */
function addEvent() {
    SONGS.forEach((name, i) => fs.writeFileSync(path.join(dataFolder, "Shows", `${name}.show`), JSON.stringify([`song${i}`, createShow(name)])))

    const projectsFile = path.join(storeFolder, "projects.json")
    const data = JSON.parse(fs.readFileSync(projectsFile, "utf8"))
    data.projects.sunday = { name: "Sunday", created: Date.now(), used: Date.now(), parent: "/", shows: SONGS.map((_name, i) => ({ id: `song${i}` })) }
    fs.writeFileSync(projectsFile, JSON.stringify(data))
}

test.afterAll(async () => {
    await close()
    folders.forEach((a) => a.removeCallback())
})

test("Every song is there after a restart in volunteer mode", async () => {
    await launch()
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
    await saveAndClose()

    addEvent()
    await launch()
    await expect(main.locator("#projectArea")).toContainText("Fourth Song", { timeout: 30_000 })
    await turnOnVolunteerMode(app!, main)
    await saveAndClose()

    for (let i = 0; i < 2; i++) {
        await launch()
        await expect(serviceOrder(main)).toBeVisible({ timeout: 30_000 })
        await expect(main.locator(".focusId")).toHaveCount(SONGS.length)
        await main.waitForTimeout(2_000)
        for (const [index, name] of SONGS.entries()) {
            await expect(main.locator(".focusId").nth(index)).toContainText(name)
            await expect(main.locator(".focusId").nth(index).locator(".grid > .main").first()).toBeAttached()
        }
        await expect(main.locator("body")).not.toContainText("Could not find show")
        await expect(main.locator("#projectArea [style*='255, 0, 0']")).toHaveCount(0)
        await close()
    }
})
