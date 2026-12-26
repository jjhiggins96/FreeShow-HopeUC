// Opens a packaged Mac app with empty settings, and fails if the main window does not load.
// Usage: node scripts/macos/smokeTest.js <path to .app> <screenshot.png>
const { _electron: electron } = require("playwright")
const { mkdtempSync, readdirSync } = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")

const [appPath, screenshotPath] = process.argv.slice(2)
const TIMEOUT = 90_000

async function run() {
    const binFolder = join(appPath, "Contents", "MacOS")
    const executablePath = join(binFolder, readdirSync(binFolder)[0])
    const dataFolder = mkdtempSync(join(tmpdir(), "hope-uc-data-"))
    const storeFolder = mkdtempSync(join(tmpdir(), "hope-uc-store-"))

    const app = await electron.launch({ executablePath, env: { ...process.env, FS_MOCK_STORE_PATH: storeFolder }, timeout: TIMEOUT })
    app.process().stderr.on("data", (data) => console.error(String(data).trimEnd()))

    // first start asks for a data folder
    await app.evaluate(({ dialog }, folder) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, dataFolder)

    const info = await app.evaluate(({ app }) => ({ name: app.getName(), version: app.getVersion(), userData: app.getPath("userData"), packaged: app.isPackaged }))
    console.log(info)
    if (!info.packaged) throw new Error("Not a packaged app")

    // a small loading window opens before the main one
    const deadline = Date.now() + TIMEOUT
    let window
    while (!window && Date.now() < deadline) {
        window = app.windows().find((a) => a.url().includes("index.html"))
        if (!window) await new Promise((resolve) => setTimeout(resolve, 500))
    }
    if (!window) throw new Error("The main window never opened")

    await window.locator(".top, .popup").first().waitFor({ state: "visible", timeout: TIMEOUT })
    await window.waitForTimeout(3000)
    await window.screenshot({ path: screenshotPath })
    console.log("Main window loaded:", await window.title())

    // closing normally can wait for a save prompt
    app.process().kill("SIGKILL")
}

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error(err)
        process.exit(1)
    })
