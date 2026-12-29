import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// The stage chat: typed in the main window, and shown on stage screens connected to this computer.
// Requires a build: npm run build

const SCREENSHOTS = process.env.CHAT_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]

const button = (group: "audience" | "stage") => main.locator(`#${group}_screens_button`)
const list = (group: string) => settingsWindow().getByTestId(`screens_${group}`)
const settingsWindow = () => main.getByTestId("settings_window")
const chat = () => main.getByTestId("chat")
/** the stage window itself, not its preview in the main window */
const findStageWindow = async () => {
    for (const page of app.windows())
        if (
            page !== main &&
            (await page
                .locator(".stage_item")
                .count()
                .catch(() => 0))
        )
            return page
    return null
}
const isOn = (group: "audience" | "stage") => expect(button(group)).toHaveClass(/\bon\b/)

async function screenshot(name: string, page = main) {
    if (!SCREENSHOTS) return
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${folders[0].name}`],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: folders[1].name }
    })
    await app.evaluate(async ({ dialog, screen }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        dialog.showOpenDialogSync = (): any => [folder]
        // pretend displays, the app is on the first one
        const display = screen.getPrimaryDisplay()
        const make = (id: number, label: string, x: number, width = 1280, height = 720) => ({ ...display, id, label, internal: id === 1, scaleFactor: 1, bounds: { x, y: 0, width, height }, workArea: { x, y: 0, width, height }, size: { width, height }, workAreaSize: { width, height } })
        const displays = [make(1, "Built-in Display", 0, 1400, 900), make(2, "Projector", 3000), make(3, "Stage TV", 5000)]
        screen.getAllDisplays = () => displays
    }, folders[2].name)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
    main.setDefaultTimeout(8_000)

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), new Promise((resolve) => setTimeout(resolve, 5_000))]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    folders.forEach((a) => a.removeCallback())
})

test("Messages typed on the Mac show in the chat item on a stage screen", async () => {
    // a stage layout with a chat
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data: "edit_layouts" })))
    await main.getByText("New layout").first().click()
    await main.locator(".addButton, .addButton button").first().click()
    await main.locator(".addMenu").getByText("More", { exact: true }).hover()
    await main.locator(".addMenu.submenu").getByText("Stage message", { exact: true }).click()
    await expect(main.locator(".stage_item .placeholder").first()).toBeVisible()
    // it has the same style options as other text
    await expect(main.locator(".stageTools")).toContainText("Stage message")
    await main.locator(".stageTools").getByText("Font", { exact: true }).click()
    await main.locator('.stageTools button[data-title*="Bold"]').click()
    await screenshot("layout")
    await main.locator(".top").getByText("Show", { exact: true }).click()

    // shown on a stage screen
    await button("stage").click()
    await list("stage").locator(".header button").last().click()
    await main.getByTestId("screen_menu").getByRole("menuitem", { name: "Stage TV" }).click()
    await settingsWindow().locator(".window-close").click()
    await button("stage").click()
    await isOn("stage")
    await expect.poll(async () => !!(await findStageWindow()), { timeout: 20_000 }).toBe(true)
    const stage = (await findStageWindow())!
    await expect(stage.getByTestId("stage_chat")).toHaveCount(0)
    await expect(stage.locator(".placeholder")).toHaveCount(0)

    // the chat can be opened before anyone has sent a message
    await main.locator("#chat_button").click()
    await chat().locator("input").fill("5 minutes left")
    await chat().locator("input").press("Enter")
    await expect(stage.getByTestId("stage_chat")).toContainText("5 minutes left")
    for (const text of ["Second message", "Third message", "Skip the last chorus and go straight to the bridge", "Fifth message", "Wrap it up"]) {
        await chat().locator("input").fill(text)
        await chat().locator("input").press("Enter")
    }

    // only the newest message, as normal text that fits inside the item
    const message = stage.getByTestId("stage_chat")
    await expect(message).toHaveText("Wrap it up")
    await expect(message.locator(".textContainer").first()).toHaveCSS("font-weight", "700")
    await screenshot("stage_short", stage)
    await chat().locator("input").fill("Skip the last chorus and go straight to the bridge, then end on the tag")
    await chat().locator("input").press("Enter")
    await expect(message).toContainText("end on the tag")
    await expect
        .poll(async () => {
            const box = (await message.boundingBox())!
            const text = (await message.locator(".lines").boundingBox())!
            return text.height > box.height * 0.3 && text.y >= box.y - 1 && text.y + text.height <= box.y + box.height + 1 && text.width <= box.width + 1
        })
        .toBe(true)
    await screenshot("chat_open")
    await screenshot("stage_screen", stage)
})

test("A screen that's opened later gets the messages", async () => {
    const stage = (await findStageWindow())!
    await stage.reload()
    await expect
        .poll(
            async () =>
                (await findStageWindow())
                    ?.getByTestId("stage_chat")
                    .textContent()
                    .catch(() => ""),
            { timeout: 20_000 }
        )
        .toContain("end on the tag")
})

test("Messages from the stage are counted, and clearing removes everything from the stage screen", async () => {
    const stage = (await findStageWindow())!
    await main.locator("#chat_button").click()
    await expect(chat()).toHaveCount(0)

    // the same as from the stage page in a browser
    await app.evaluate(({ BrowserWindow }) => {
        const window = BrowserWindow.getAllWindows().find((w) => w.getTitle() === "Hope UC Studio")!
        window.webContents.send("STAGE", { id: "test", channel: "CHAT_SEND", data: { text: "Need more monitor", sender: "Drums" } })
    })
    await expect(main.locator("#chat_button .unread")).toHaveText("1")
    await expect(main.locator(".chat-toast")).toContainText("Need more monitor")
    // replies are only for the operator
    await expect(stage.getByTestId("stage_chat")).toContainText("end on the tag")
    await expect(stage.getByTestId("stage_chat")).not.toContainText("Need more monitor")
    await screenshot("incoming")

    // also available to volunteers
    await main.locator('.top button[data-title*="volunteers"]').click()
    await expect(main.getByText("Exit service mode")).toBeVisible()
    await main.locator("#chat_button").click()
    await expect(main.locator("#chat_button .unread")).toHaveCount(0)
    await expect(chat()).toContainText("Need more monitor")
    await screenshot("service_mode")

    await chat().locator('button[data-title*="Clear the messages"]').click()
    await expect(stage.getByTestId("stage_chat")).toHaveCount(0)
    await expect(chat()).not.toContainText("Need more monitor")
})
