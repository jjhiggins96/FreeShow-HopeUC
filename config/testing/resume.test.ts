import { expect, test, type Page } from "@playwright/test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"

// Closing one version and opening another should bring back the same event and slide.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const folder = mkdtempSync(path.join(tmpdir(), "resume test "))
const storeFolder = path.join(folder, "store")
const configPath = path.join(storeFolder, "config.json")
const readConfig = () => JSON.parse(readFileSync(configPath, "utf8"))

let app: ElectronApplication
let main: Page

async function launch() {
    app = await electron.launch({ args: [".", "--no-sandbox"], env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder } })
    await app.evaluate(
        async ({ dialog }, dataFolder) => {
            dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [dataFolder] })
        },
        path.join(folder, "data")
    )
    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
}

/** the way an update or switching back closes the app */
async function saveAndClose() {
    const electronProcess = app.process()
    const closed = new Promise((resolve) => electronProcess.once("exit", resolve))
    const mainWindow = await app.browserWindow(main)
    await mainWindow.evaluate((w) => w.webContents.send("MAIN", { channel: "CLOSE", data: true }))
    await closed
}

const liveText = () => main.locator(".previewOutput, .preview").first().innerText()
// the whole event is in the list
const openedSlides = () => main.locator(".flowItem.isActive .grid > .main")

test.afterAll(async () => {
    app?.process()?.kill("SIGKILL")
    await delay(500)
    rmSync(folder, { recursive: true, force: true })
})

test("another version opens with the same slide live", async () => {
    await launch()
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    for (const name of ["First song", "Second song"]) {
        await main.getByText("New show").first().click()
        await main.locator("#name").fill(name)
        await main.getByText("Quick Lyrics").click()
        await main.getByPlaceholder("[Verse]").fill(`[Verse]\n${name} verse\n\n[Chorus]\n${name} chorus`)
        await main.getByTestId("create.show.popup.new.show").click()
        await expect(main.locator(".popup")).toHaveCount(0) // it fades out, and would catch the next click
        await expect(openedSlides()).toHaveCount(2)
    }

    // put the second slide of the second song on the screens
    await openedSlides().nth(1).click()
    await expect.poll(liveText).toContain("Second song chorus")
    await saveAndClose()

    const { resume } = readConfig()
    expect(Object.values<any>(resume.live)[0].slide.index).toBe(1)
    expect(resume.item.index).toBe(1)

    // the same version again is a normal start
    await launch()
    await expect(openedSlides().first()).toBeVisible({ timeout: 30_000 })
    await delay(3000)
    expect(await liveText()).not.toContain("chorus")
    expect(readConfig().resume).toBeNull()
    await saveAndClose()

    // pretend that another version was closed
    writeFileSync(configPath, JSON.stringify({ ...readConfig(), resume: { ...resume, version: "0.0.1", closedAt: Date.now() } }))
    await launch()
    await expect.poll(liveText, { timeout: 30_000 }).toContain("Second song chorus")
    await expect(openedSlides().first()).toContainText("Second song")
    expect(readConfig().resume).toBeNull()
})
