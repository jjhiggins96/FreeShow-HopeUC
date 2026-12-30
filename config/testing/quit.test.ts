import { expect, test, type Page } from "@playwright/test"
import { mkdtempSync, rmSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"

// Closing the app has to be confirmed, and nothing may close before that.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.QUIT_SCREENSHOTS || ""
const folder = mkdtempSync(path.join(tmpdir(), "quit test "))

let app: ElectronApplication
// kept, because it can't be looked up once the app has quit
let appProcess: ReturnType<ElectronApplication["process"]> | undefined
let main: Page

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: {
            ...process.env,
            NODE_ENV: "production",
            FS_MOCK_STORE_PATH: path.join(folder, "store")
        }
    })
    appProcess = app.process()
    await app.evaluate(
        async ({ dialog }, dataFolder) => {
            dialog.showOpenDialog = async (): Promise<any> => ({
                canceled: false,
                filePaths: [dataFolder]
            })
        },
        path.join(folder, "data")
    )
    await expect
        .poll(() => app.windows().some((w) => w.url().includes("index.html")), {
            timeout: 30_000
        })
        .toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
})

test.afterAll(async () => {
    appProcess?.kill("SIGKILL")
    await delay(500)
    rmSync(folder, { recursive: true, force: true })
})

test("asks before closing, and keeps every window open until then", async () => {
    const question = main.locator(".popup").filter({ hasText: "Are you sure you want to quit?" })
    const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
    // Cmd + Q and the menu
    const quit = () => app.evaluate(({ app }) => setTimeout(() => app.quit()))

    // stands in for a screen
    await app.evaluate(({ BrowserWindow }) => void new BrowserWindow({ show: false }))
    await delay(3000)
    const open = await windows()

    await quit()
    await expect(question).toBeVisible()
    if (SCREENSHOTS) {
        await delay(400)
        await main.screenshot({ path: `${SCREENSHOTS}/quit.png` })
    }
    expect(await windows()).toBe(open)

    await question.getByText("Cancel").click()
    await expect(question).toBeHidden()
    expect(await windows()).toBe(open)

    // the red button on the window
    const mainWindow = await app.browserWindow(main)
    await mainWindow.evaluate((w) => w.close())
    await expect(question).toBeVisible()
    await main.keyboard.press("Escape")
    await expect(question).toBeHidden()
    expect(await windows()).toBe(open)

    const closed = new Promise((resolve) => appProcess!.once("exit", resolve))
    await quit()
    await expect(question.getByText("Quit without saving")).toBeHidden()
    await question.locator("button", { hasText: /^\s*Quit/ }).click()
    await closed
})
