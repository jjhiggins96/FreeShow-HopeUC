import { expect, test, type Page } from "@playwright/test"
import { mkdtempSync, rmSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"

// Switching back to the previous version has to be confirmed.
// The switch itself only works in the Mac app: see scripts/macos/smokeTest.js
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.GO_BACK_SCREENSHOTS || ""
const folder = mkdtempSync(path.join(tmpdir(), "go back test "))

let app: ElectronApplication
let main: Page

test.beforeAll(async () => {
    app = await electron.launch({ args: [".", "--no-sandbox"], env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: path.join(folder, "store") } })
    await app.evaluate(
        async ({ dialog, ipcMain }, dataFolder) => {
            dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [dataFolder] })

            // answer like a Mac that has been updated
            const shared = globalThis as any
            shared.switched = 0
            ipcMain.prependListener("MAIN", (e: any, msg: any, listenerId: string) => {
                if (msg.channel === "UPDATE_PREVIOUS") e.reply("MAIN", { channel: "UPDATE_PREVIOUS", data: "1.0.9" }, listenerId)
                if (msg.channel === "UPDATE_GO_BACK") shared.switched++
            })
        },
        path.join(folder, "data")
    )
    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!

    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()
    await main.locator(".top button[data-title*=Settings i]").click()
})

test.afterAll(async () => {
    app?.process()?.kill("SIGKILL")
    await delay(500)
    rmSync(folder, { recursive: true, force: true })
})

test("asks before switching back", async () => {
    const goBack = main.getByText("Switch back to version")
    const question = main.getByTestId("go_back_confirm")
    const switched = () => app.evaluate(() => (globalThis as any).switched)

    await goBack.click()
    await expect(question).toContainText("Switch back to version 1.0.9? Are you sure?")
    expect(await switched()).toBe(0)
    if (SCREENSHOTS) await main.screenshot({ path: `${SCREENSHOTS}/are-you-sure.png` })

    await question.getByText("Cancel").click()
    await expect(question).toBeHidden()
    expect(await switched()).toBe(0)

    await goBack.click()
    await question.getByText("Yes, switch now").click()
    await expect.poll(switched).toBe(1)
})
