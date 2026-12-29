import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Looks: what each screen shows, switched all at once.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.LOOKS_SCREENSHOTS || ""
const IMAGE = process.env.LOOKS_IMAGE || path.join(process.cwd(), "public/import-logos/freeshow.webp")

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const [storeFolder, dataFolder] = folders.map((a) => a.name)

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(async ({ dialog, ipcMain }, folder) => {
        // looks are switched from the menu bar, which is only made on macOS
        ipcMain.on("MAIN", (_e, msg) => msg.channel === "MENU_BAR" && ((globalThis as any).menuBarState = msg.data))
        ;(process as any).getBuiltinModule("os").platform = () => "darwin"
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

const topTab = (name: string) => main.locator(".top").getByText(name, { exact: true })
const settingsPage = (name: string) => main.locator(".main > button#button", { hasText: name })
const openSettings = () => clickMenu("settings")
const settingsWindow = () => main.getByTestId("settings_window")
const closeSettings = () => settingsWindow().locator(".window-close").click()
const tick = (screen: string, layer: string) => main.getByRole("checkbox", { name: `${screen}: ${layer}` })
const screenSelect = () => main.getByTestId("screen_select")
const screenOption = (name: string) => screenSelect().getByRole("option", { name, exact: true })
async function selectScreen(name: string) {
    await screenSelect().locator(".current").click()
    await screenOption(name).click()
    await expect(screenSelect().getByRole("option")).toHaveCount(0)
}

// Screens > Live
const clickMenu = async (id: string) => (await app.browserWindow(main)).evaluate((window, data) => window.webContents.send("MAIN", { channel: "MENU", data }), id)
const menuLooks = async (): Promise<{ id: string; name: string; live: boolean }[]> => {
    const state = await app.evaluate(() => (globalThis as any).menuBarState)
    return (state?.looks || []).map((a) => ({ ...a, live: a.id === state.activeLook }))
}
const liveLook = async () => (await menuLooks()).find((a) => a.live)?.name
async function useLook(name: string) {
    const id = async () => (await menuLooks()).find((a) => a.name === name)?.id
    await expect.poll(id).toBeTruthy()
    await clickMenu(`look:${await id()}`)
}

/** the actual output windows, not the previews in the main window */
const screens = () => app.windows().filter((w) => w !== main && w.url().includes("index.html"))
const textOnScreens = async () => (await Promise.all(screens().map((w) => w.locator("body").innerText()))).filter((a) => a.includes("first slide text")).length
const imagesOnScreens = async () => (await Promise.all(screens().map((w) => w.locator("body").innerHTML()))).filter((a) => a.includes("background" + path.extname(IMAGE))).length

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Looks Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(2)
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("Each screen shows what the look says", async () => {
    await expect(main.getByTestId("top_clock")).toHaveText(/^\s*\d{1,2}:\d{2}( [AP]M)?\s*$/)

    // nothing extra with a single screen
    await expect(screenSelect()).toHaveCount(0)

    // add a screen
    await openSettings()
    await settingsPage("Screens").click()
    await settingsWindow().getByRole("button", { name: "Screen Options…" }).click()
    await main.getByText("New screen").click({ modifiers: ["Control"] })
    await main.keyboard.press("Enter") // name
    await delay(500)
    // the quick way to add a screen (Ctrl) does not open its window until it's turned off and on
    await main.locator("[role=switch]", { hasText: "Enabled" }).click()
    await delay(500)
    await main.locator("[role=switch]", { hasText: "Enabled" }).click()
    await expect.poll(() => screens().length, { timeout: 20_000 }).toBe(2)

    await clickMenu("edit_looks")
    await expect(tick("Primary", "Slides")).toBeDisabled()
    const names = await main.locator("thead th").allInnerTexts()
    expect(names).toHaveLength(2)
    const second = names.find((a) => a !== "Primary")!

    // both show the slide by default
    await topTab("Show").click()
    await closeSettings()
    await main.locator(".grid > .main").first().click()
    await expect.poll(textOnScreens).toBe(2)

    // a new look changes nothing until something is changed
    await clickMenu("edit_looks")
    await settingsWindow().getByRole("button", { name: "New look" }).click()
    await settingsWindow().locator(".header input").fill("Video wall")
    await settingsWindow().locator(".header input").blur()
    await tick(second, "Slides").click()
    await expect(tick(second, "Slides")).not.toBeChecked()
    await expect(tick("Primary", "Slides")).toBeChecked()
    await delay(1_000)
    expect(await textOnScreens()).toBe(2)
    await screenshot("looks-page")

    await main.getByRole("button", { name: "Put on screens" }).click()
    await expect.poll(textOnScreens).toBe(1)

    // live changes are shown right away
    await tick(second, "Slides").click()
    await expect.poll(textOnScreens).toBe(2)
    await tick(second, "Slides").click()
    await expect.poll(textOnScreens).toBe(1)
    await screenshot("looks-live")
})

test("Switches from the menu bar", async () => {
    await topTab("Show").click()
    await closeSettings()
    await expect.poll(liveLook).toBe("Video wall")

    await useLook("Default")
    await expect.poll(textOnScreens).toBe(2)
    await useLook("Video wall")
    await expect.poll(textOnScreens).toBe(1)
})

test("Text is removed when a live slide is clicked again and cleared right away", async () => {
    await topTab("Show").click()
    // (a click takes effect just after the event, so a shorter wait would clear before it)
    for (const wait of [30, 60, 200, 400]) {
        await useLook("Default")
        await main.locator(".grid > .main").first().click()
        await expect.poll(textOnScreens).toBe(2)
        await delay(1_000)

        await main.locator(".grid > .main").first().click()
        await delay(wait)
        await useLook("Video wall")
        await expect.poll(textOnScreens, { message: `look after ${wait} ms`, timeout: 3_000 }).toBe(1)

        // comes back while it's still fading out
        await useLook("Default")
        await delay(wait)
        await useLook("Video wall")
        await delay(wait)
        await useLook("Default")
        await delay(1_500)
        expect(await textOnScreens(), `back after ${wait} ms`).toBe(2)

        await main.locator(".grid > .main").first().click()
        await delay(wait)
        await main.keyboard.press("F2")
        await expect.poll(textOnScreens, { message: `clear after ${wait} ms`, timeout: 3_000 }).toBe(0)
    }
    await main.locator(".grid > .main").first().click()
    await useLook("Video wall")
    await expect.poll(textOnScreens).toBe(1)
})

test("Backgrounds can be on one screen only", async () => {
    await main.locator(".drawer #shows").click()
    await main.getByTestId("library_media").click()
    await main.getByTestId("media_bin_drop_zone").getByText("Media bin", { exact: true }).click()

    const image = path.join(dataFolder, `background${path.extname(IMAGE)}`)
    fs.copyFileSync(IMAGE, image)
    await main.evaluate(() => {
        const input = document.createElement("input")
        Object.assign(input, { id: "testFiles", type: "file" })
        document.body.append(input)
    })
    await main.locator("#testFiles").setInputFiles([image])
    await main.evaluate(() => {
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(document.querySelector<HTMLInputElement>("#testFiles")!.files![0])
        document.querySelector("[data-testid=media_bin_drop_zone] .grid")!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }))
        document.querySelector("#testFiles")!.remove()
    })
    await useLook("Default")
    await main.getByTestId("media_bin_drop_zone").locator(".selectElem", { hasText: "background" }).locator(".over").click()
    await expect.poll(imagesOnScreens).toBe(2)

    await clickMenu("edit_looks")
    await main.locator(".look", { hasText: "Default" }).click()
    await settingsWindow().getByRole("button", { name: "New look" }).click()
    await settingsWindow().locator(".header input").fill("Lyrics only")
    await settingsWindow().locator(".header input").blur()
    await tick("Primary", "Backgrounds").click()
    await tick("Primary", "Full-screen").click()
    await main.getByRole("button", { name: "Put on screens" }).click()
    await expect.poll(imagesOnScreens).toBe(1)

    await topTab("Show").click()
    await closeSettings()
    await main.locator(".grid > .main").first().click()
    await expect.poll(textOnScreens).toBe(2)
    await useLook("Video wall")
    await expect.poll(textOnScreens).toBe(1)
    await screenshot("main-page")
    // all screens, or one large screen
    const previews = main.locator("#previewArea .multipleOutputs .previewOutput")
    const second = (await main.locator("#previewArea .outputTitle p").allInnerTexts()).find((a) => a !== "Primary")!
    await expect(previews).toHaveCount(2)
    await expect(screenSelect()).toHaveText("All screens")
    // looks are in the menu bar only
    await expect(main.locator("#previewArea").getByText("Video wall")).toHaveCount(0)
    await selectScreen("Primary")
    await expect(screenSelect()).toHaveText("Primary")
    await expect(previews).toHaveCount(1)
    await expect(previews).toContainText("first slide text")
    await screenshot("one-screen")
    await selectScreen(second)
    await expect(previews).not.toContainText("first slide text")
    // only the preview changes
    expect(await textOnScreens()).toBe(1)

    // Escape closes the menu, and does not clear the screens
    await screenSelect().locator(".current").click()
    await expect(screenOption("Primary")).toBeVisible()
    await main.keyboard.press("Escape")
    await expect(screenOption("Primary")).toHaveCount(0)
    await delay(1_000)
    expect(await textOnScreens()).toBe(1)

    // the keyboard still changes slides after using the menu
    await main.keyboard.press("ArrowRight")
    await expect.poll(textOnScreens).toBe(0)
    await expect(screenOption("Primary")).toHaveCount(0)
    await main.keyboard.press("ArrowLeft")
    await expect.poll(textOnScreens).toBe(1)

    await selectScreen("All screens")
    await expect(previews).toHaveCount(2)

    // volunteers can switch, but not edit
    await main.locator('.top button[data-title*="volunteers"]').click()
    await expect(main.getByText("Exit service mode")).toBeVisible()
    await clickMenu("edit_looks")
    await delay(500)
    await expect(settingsWindow()).toHaveCount(0)
    await screenshot("service-mode")
    await useLook("Default")
    await expect.poll(textOnScreens).toBe(2)
    await useLook("Video wall")
    await main.getByText("Exit service mode").click()
})

test("Looks are kept after a restart, and can be deleted", async () => {
    await main.keyboard.press("Control+s")
    await delay(2_000)
    await quit()
    await launch()

    await expect.poll(liveLook, { timeout: 30_000 }).toBe("Video wall")
    expect((await menuLooks()).map((a) => a.name)).toEqual(["Default", "Lyrics only", "Video wall"])

    // deleting the live look goes back to default
    await clickMenu("edit_looks")
    await expect(settingsWindow().locator(".header input")).toHaveValue("Video wall")
    await main.locator(".header button[data-title*='Delete']").click()
    await main.locator(".popup").getByText("Yes", { exact: true }).click()
    await expect(main.locator(".look", { hasText: "Video wall" })).toHaveCount(0)
    await topTab("Show").click()
    await closeSettings()
    await expect.poll(liveLook).toBe("Default")
})
