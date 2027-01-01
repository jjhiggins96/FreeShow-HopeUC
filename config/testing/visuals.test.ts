import { expect, test, type Locator, type Page } from "@playwright/test"
import { execFileSync } from "child_process"
import fs from "fs"
import path from "path"
import { chromium, _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { turnOnVolunteerMode } from "./volunteerMode"

// Visuals: moods and looping clips behind the words. Requires a build (npm run build) and ffmpeg.
// The iPad test also needs Chromium ("npx playwright install chromium", or its path in CHROMIUM_PATH).

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.VISUALS_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
let outputWindow: Page
let sourceFolder = ""
let storeFolder = ""
const folders: tmp.DirResult[] = []

function tmpFolder() {
    const folder = tmp.dirSync({ unsafeCleanup: true })
    folders.push(folder)
    return folder.name
}

async function screenshot(name: string) {
    if (SCREENSHOTS) await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

function createClip(name: string, colors: string[]) {
    const filePath = path.join(sourceFolder, `${name}.mp4`)
    const options = colors.map((color, i) => `c${i}=${color}`).join(":")
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `gradients=s=640x360:r=30:d=4:speed=0.02:n=${colors.length}:${options}:seed=${name.length}`, "-pix_fmt", "yuv420p", filePath])
    return filePath
}

test.beforeAll(async () => {
    storeFolder = tmpFolder()
    app = await electron.launch({ args: [".", "--no-sandbox"], env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder } })

    const dataFolder = tmpFolder()
    sourceFolder = tmpFolder()
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
    }, dataFolder)

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Visuals Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(slides()).toHaveCount(2)

    await expect.poll(() => findOutputWindow(), { timeout: 20_000 }).toBeTruthy()
    outputWindow = findOutputWindow()!
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

const findOutputWindow = () => app.windows().find((w) => w !== main && w.url().includes("index.html"))
const slides = () => main.locator(".grid > .main")
const tab = (name: string) => main.locator(".top").getByText(name, { exact: true }).click()
const grid = () => main.getByTestId("visuals_grid")
/** a column of the grid */
const mood = (name: string) => grid().locator(".column", { hasText: name })
const layer = (index: number) => main.getByTestId(`layer_${index}`)
const cell = (index: number, column: number) =>
    layer(index)
        .locator(".cell")
        .nth(column - 1)
const settings = () => main.getByTestId("clip_settings")
const effect = (name: string) => main.getByTestId("effects").locator(".clip", { hasText: name })
const clip = (name: string) => main.getByTestId("clips").locator(".clip", { hasText: name })
const quickMood = (name: string) => main.getByTestId("mood_buttons").locator("button", { hasText: name })

/** in small steps, as the places to drop on show up after it has started */
async function drag(source: Locator, target: Locator) {
    await source.waitFor()
    await target.waitFor()
    await source.scrollIntoViewIfNeeded()
    // slides are drawn again right after the page is opened
    await expect.poll(async () => !!(await source.boundingBox()) && !!(await target.boundingBox())).toBe(true)
    await delay(300)
    const from = (await source.boundingBox())!
    const to = (await target.boundingBox())!
    await main.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await main.mouse.down()
    await main.mouse.move(from.x + from.width / 2 - 20, from.y + from.height / 2, { steps: 4 })
    await main.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 })
    await delay(200)
    await main.mouse.move(to.x + to.width / 2 + 3, to.y + to.height / 2, { steps: 3 })
    await main.mouse.up()
}

/** names of the clips that can be seen on the actual screen */
const shown = (index = 1) =>
    outputWindow.evaluate((index) => {
        const layer = document.querySelector<HTMLElement>(`[data-testid=visuals_layer_${index}]`)
        if (!layer) return []
        return [...layer.querySelectorAll<HTMLElement>("[data-path]")].filter((a) => Number(getComputedStyle(a).opacity) > 0.99).map((a) => a.dataset.path!.split(/[\\/]/).pop()!.split(".")[0])
    }, index)
const expectShown = (names: string[], index = 1) => expect.poll(() => shown(index), { timeout: 10_000 }).toEqual(names)
const isPlaying = () => outputWindow.evaluate(() => [...document.querySelectorAll<HTMLVideoElement>("[data-testid^=visuals_layer] video")].some((a) => !a.paused && a.currentTime > 0))

async function dropFiles(paths: string[], target = "[data-testid=visuals_page]") {
    await main.evaluate(() => {
        document.querySelector("#testFiles")?.remove()
        const input = document.createElement("input")
        Object.assign(input, { id: "testFiles", type: "file", multiple: true, hidden: true })
        document.body.append(input)
    })
    await main.locator("#testFiles").setInputFiles(paths)
    await main.evaluate((target) => {
        const dataTransfer = new DataTransfer()
        ;[...document.querySelector<HTMLInputElement>("#testFiles")!.files!].forEach((file) => dataTransfer.items.add(file))
        const element = document.querySelector(target)!
        ;["dragover", "drop"].forEach((type) => element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })))
    }, target)
}

test("Set up moods, and change the visuals behind the words", async () => {
    test.setTimeout(120_000)

    await slides().nth(0).click()
    await tab("Visuals")
    await expect(mood("Worship")).toBeVisible()
    await screenshot("empty")

    // ADD CLIPS
    await dropFiles([createClip("Forest light", ["0x001a10", "0x2da44e", "0x0b4f3a", "0xd3f9a0"])])
    await expect(main.getByTestId("clips").locator(".clip")).toHaveCount(1)
    // files in a cell also fill the ones after it
    const files = [createClip("Blue flow", ["0x04103a", "0x1f6feb", "0x0a2a6e", "0x7fd4ff"]), createClip("Ember", ["0x2a0500", "0xe8590c", "0x7a1500", "0xffc078"]), createClip("Violet haze", ["0x12002e", "0x8957e5", "0x3b0a6b", "0xf0a6ff"])]
    await dropFiles(files, "[data-testid=layer_1] .cell")
    await expect(main.getByTestId("clips").locator(".clip")).toHaveCount(4)
    await expect(cell(1, 1)).toContainText("Blue flow")
    await expect(cell(1, 2)).toContainText("Ember")
    await expect(cell(1, 3)).toContainText("Violet haze")

    // from the library to the selected cell
    await cell(1, 6).locator(".play").click()
    await clip("Forest light").locator(".play").click()
    await expect(cell(1, 6)).toContainText("Forest light")

    // RENAME, without changing the screens
    await main.getByText("Edit grid").click()
    await mood("Prayer").click()
    await main.getByLabel("Name", { exact: true }).fill("Quiet")
    await expect(mood("Quiet")).toBeVisible()
    await delay(500)
    await screenshot("setup")
    expect(await shown()).toEqual([])
    await main.getByText("Done", { exact: true }).click()

    // moods and clips are saved
    await main.keyboard.press("Control+s")
    await expect.poll(() => fs.readdirSync(storeFolder, { recursive: true, encoding: "utf8" }).some((a) => a.endsWith(".json") && /"visuals":\s*\{[^]*Quiet/.test(fs.readFileSync(path.join(storeFolder, a), "utf8")))).toBe(true)

    // PLAY
    await mood("Worship").click()
    await expectShown(["Blue flow"])
    expect(await isPlaying()).toBe(true)
    await expect(mood("Worship")).toHaveClass(/live/)
    await expect(outputWindow.locator("body")).toContainText("first slide text")
    await delay(1_000)
    await screenshot("live")

    // crossfade: the old clip stays until the new one is all the way in
    await mood("Upbeat").click()
    await expect.poll(() => outputWindow.locator("[data-testid=visuals_layer_1] [data-path]").count(), { intervals: [50] }).toBe(2)
    await expectShown(["Ember"])
    // the name of a clip only selects it
    await cell(1, 6).locator(".label").click()
    await expect(cell(1, 6)).toHaveClass(/selected/)
    await delay(300)
    expect(await shown()).toEqual(["Ember"])
    await cell(1, 6).locator(".play").click()
    await expectShown(["Forest light"])
    await expect(cell(1, 6)).toHaveClass(/live/)
    await expect(mood("Upbeat")).not.toHaveClass(/live/)
})

test("The visuals keep playing when the slide changes", async () => {
    await tab("Show")
    await slides().nth(1).click()
    await expect(outputWindow.locator("body")).toContainText("second slide text")
    await expectShown(["Forest light"])

    // from the right column
    await main.getByTestId("side_tools").locator(".tabs button").nth(5).click()
    await quickMood("Worship").click()
    await expectShown(["Blue flow"])
    await delay(500)
    await screenshot("right-column")

    // fade out leaves the words
    await quickMood("Fade visuals out").click()
    await expectShown([])
    await expect(outputWindow.locator("body")).toContainText("second slide text")
})

test("Media started later covers the visuals", async () => {
    await quickMood("Quiet").click()
    await expectShown(["Violet haze"])

    await main.locator(".drawer #shows").click()
    const zone = main.getByTestId("media_bin_drop_zone")
    await zone.getByText("Backgrounds", { exact: true }).click()
    await zone.locator(".selectElem", { hasText: "Ember" }).locator(".over").click()
    await expectShown([])
    await expect(quickMood("Quiet")).toHaveAttribute("aria-pressed", "false")

    // tapping a mood again shows it
    await quickMood("Quiet").click()
    await expectShown(["Violet haze"])
})

test("An iPad or phone changes the visuals, with the password", async () => {
    test.setTimeout(120_000)

    // LINK
    await tab("Visuals")
    await main.getByText("iPad & phone").click()
    await expect(main.locator(".popup")).toContainText(/:5510\/visuals/)
    await expect(main.locator(".popup")).toContainText("Add to Home Screen")
    await delay(500)
    await screenshot("connect")
    const password = /password:?\s*(\d{6})/i.exec(await main.locator(".popup").innerText())?.[1] || ""
    expect(password).toHaveLength(6)
    await main.locator(".popup .popup-close").click()

    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
    try {
        const url = "http://localhost:5510/visuals"
        const iPad = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true })).newPage()
        const errors: string[] = []
        const sent: string[] = []
        iPad.on("websocket", (ws) => ws.on("framesent", (a) => sent.push(a.payload.toString())))
        iPad.on("pageerror", (err) => errors.push(err.message))
        const devicePicture = async (page: Page, name: string) => {
            if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
        }

        // a device without the password gets nothing, even if it asks
        const received: string[] = []
        const stranger = await (await browser.newContext()).newPage()
        stranger.on("websocket", (ws) => ws.on("framereceived", (a) => received.push(a.payload.toString())))
        await stranger.goto(url)
        await expect(stranger.getByLabel("Password")).toBeVisible()

        // PASSWORD
        await iPad.goto(url)
        await iPad.getByLabel("Password").fill("1")
        await iPad.getByText("Connect", { exact: true }).tap()
        await expect(iPad.getByRole("alert")).toHaveText("That password isn't right.")
        await devicePicture(iPad, "ipad-password")
        await iPad.getByLabel("Password").fill(password)
        await iPad.getByText("Connect", { exact: true }).tap()

        // CHANGE VISUALS
        const button = (page: Page, name: string) => page.locator(".moods button", { hasText: name })
        await button(iPad, "Upbeat").tap()
        await expectShown(["Ember"])
        await expect(button(iPad, "Upbeat")).toHaveClass(/live/)
        await expect(iPad.locator(".grid img")).toHaveCount(4, { timeout: 20_000 })

        // what the computer does shows on the iPad
        await mood("Worship").click()
        await expect(button(iPad, "Worship")).toHaveClass(/live/)
        await iPad.locator(".grid .clip", { hasText: "Forest light" }).tap()
        await expectShown(["Forest light"])
        await button(iPad, "Quiet").tap()
        await expectShown(["Violet haze"])

        // a live picture of the screen
        const picture = iPad.getByAltText("On the screens now")
        await expect(picture).toBeVisible({ timeout: 10_000 })
        const first = await picture.getAttribute("src")
        await expect.poll(() => picture.getAttribute("src"), { timeout: 10_000 }).not.toBe(first)
        await delay(2_500)
        await devicePicture(iPad, "ipad")
        await iPad.setViewportSize({ width: 820, height: 1180 })
        await devicePicture(iPad, "ipad-upright")

        // a phone stays connected after closing the page
        const phone = await (await browser.newContext({ viewport: { width: 393, height: 760 }, deviceScaleFactor: 3, hasTouch: true })).newPage()
        await phone.goto(url)
        await phone.getByLabel("Password").fill(password)
        await phone.getByText("Connect", { exact: true }).tap()
        await expect(button(phone, "Quiet")).toHaveClass(/live/)
        await phone.reload()
        await expect(button(phone, "Quiet")).toHaveClass(/live/)
        await expect(phone.locator(".grid")).toBeHidden()
        await expect(phone.getByAltText("On the screens now")).toBeVisible({ timeout: 10_000 })
        await expect(phone.locator(".moods img")).toHaveCount(3)
        await devicePicture(phone, "phone")

        // connects again by itself after the Wi-Fi drops
        let dropWiFi = () => {}
        await phone.routeWebSocket(/socket\.io/, (ws) => {
            ws.connectToServer()
            dropWiFi = () => void ws.close()
        })
        await phone.reload()
        await expect(button(phone, "Quiet")).toHaveClass(/live/)
        await delay(1_000)
        dropWiFi()
        await expect(phone.locator(".now")).toContainText("Reconnecting")
        await expect(button(phone, "Quiet")).toBeDisabled()
        await expect(button(phone, "Quiet")).toBeEnabled({ timeout: 15_000 })

        // locked on the computer
        await main.keyboard.press("Control+l")
        await expect(button(phone, "Quiet")).toBeDisabled()
        await main.keyboard.press("Control+l")
        await expect(button(phone, "Quiet")).toBeEnabled()

        // FADE OUT leaves the words
        await phone.getByText("Fade visuals out").tap()
        await expectShown([])
        await expect(outputWindow.locator("body")).toContainText("second slide text")
        await expect(iPad.locator(".now")).toContainText("No visuals playing")

        // the stranger: still nothing
        const messages = sent.filter((a) => a.startsWith("42")).map((a) => JSON.parse(a.slice(2))[1])
        const attempts = ["VISUALS_MOOD", "VISUALS_CELL", "VISUALS_THUMBNAIL", "OUTPUT_FRAME"].map((channel) => messages.find((a) => a.channel === channel))
        expect(attempts.every(Boolean)).toBe(true)
        await stranger.evaluate(async (attempts) => {
            const script = document.createElement("script")
            script.src = "/socket.io/socket.io.js"
            document.head.append(script)
            await new Promise((resolve) => (script.onload = resolve))
            const w = window as any
            const socket = w.io()
            w.got = []
            socket.on("REMOTE", (msg: any) => w.got.push(msg.channel))
            attempts.forEach((msg) => socket.emit("REMOTE", msg))
        }, attempts)
        await delay(1_500)
        expect(await stranger.evaluate(() => (window as any).got.filter((a: string) => /VISUALS|OUTPUT_FRAME/.test(a)))).toEqual([])
        expect(received.filter((a) => /VISUALS|OUTPUT_FRAME/.test(a))).toEqual([])
        expect(await shown()).toEqual([])
        expect(errors).toEqual([])
    } finally {
        await browser.close()
    }
})

/** average of the red, green and blue on the actual screen: 0 to 255 */
async function getColor() {
    const image = (await outputWindow.screenshot({ type: "jpeg" })).toString("base64")
    return main.evaluate(async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 36 })
        const context = canvas.getContext("2d")!
        context.drawImage(img, 0, 0, 64, 36)
        const { data } = context.getImageData(0, 0, 64, 36)
        return [0, 1, 2].map((channel) => data.filter((_, i) => i % 4 === channel).reduce((sum, value) => sum + value, 0) / (64 * 36))
    }, "data:image/jpeg;base64," + image)
}
const getBrightness = async () => (await getColor()).reduce((sum, value) => sum + value / 3, 0)

/** puts a clip from the library in a cell, without playing it */
async function fill(index: number, column: number, name: string) {
    await cell(index, column).locator(".label").click()
    await main.locator("[data-testid=clips] .clip, [data-testid=effects] .clip", { hasText: name }).locator(".play").click()
    await expect(cell(index, column)).toContainText(name)
}

test("The ready-made clips fill the empty columns, and effects go on top", async () => {
    test.setTimeout(120_000)
    await tab("Visuals")
    await main.getByText("Add ready-made clips").click()
    await expect(main.getByTestId("clips").locator(".clip")).toHaveCount(4 + 18, { timeout: 30_000 })
    await expect(main.getByTestId("effects").locator(".clip")).toHaveCount(8)
    await expect(main.getByText("Add ready-made clips")).toHaveCount(0)
    // own clips stay
    await expect(cell(1, 1)).toContainText("Blue flow")

    // a column can have an effect
    await mood("Welcome").click()
    await expectShown(["Rainbow Waves"])
    await expectShown(["Confetti"], 2)
    await expect(cell(2, 5)).toHaveClass(/live/)
    await expect(outputWindow.locator("body")).toContainText("second slide text")
    await expect(main.locator("[data-testid=clips] img, [data-testid=effects] img")).toHaveCount(22 + 8, { timeout: 30_000 })
    await delay(1_500)
    await screenshot("ready-made")
    if (SCREENSHOTS) await outputWindow.screenshot({ path: `${SCREENSHOTS}/output-welcome.png` })

    // columns without one remove it
    await mood("Sermon").click()
    await expectShown(["Teal Drift"])
    await expectShown([], 2)

    // the black of an effect is see-through
    const before = await getBrightness()
    await fill(2, 4, "Dust")
    await cell(2, 4).locator(".play").click()
    await expectShown(["Dust"], 2)
    expect(before).toBeGreaterThan(20)
    // (the brightness of a clip changes a bit while it plays)
    expect(await getBrightness()).toBeGreaterThan(before * 0.65)
    await layer(2).getByLabel("Only show this layer").click()
    await expect.poll(getBrightness, { timeout: 10_000 }).toBeLessThan(before * 0.4)
    await layer(2).getByLabel("Only show this layer").click()

    // it stays when another layer changes
    await cell(1, 1).locator(".play").click()
    await expectShown(["Blue flow"])
    await expectShown(["Dust"], 2)
    await layer(2).getByLabel("Clear layer").click()
    await expectShown([], 2)
    await expectShown(["Blue flow"])
})

test("Clips come back after their files are gone", async () => {
    await fadeOutAll()
    const bin = path.dirname(await binFile("Sunrise.mp4"))
    const gone = ["Sunrise.mp4", "Dust.mp4", "Ember.mp4"]
    const away = tmpFolder()
    gone.forEach((name) => {
        fs.copyFileSync(path.join(bin, name), path.join(away, name))
        fs.rmSync(path.join(bin, name))
    })

    // opening the page puts back the ones that come with the app, and tells about the others
    await tab("Show")
    await tab("Visuals")
    await expect(main.getByTestId("missing_clips")).toContainText("Ember")
    await expect(main.getByTestId("missing_clips")).not.toContainText("Sunrise")
    await delay(500)
    await screenshot("missing-clips")
    expect(fs.statSync(path.join(bin, "Sunrise.mp4")).size).toBe(fs.statSync(path.join(away, "Sunrise.mp4")).size)
    expect(fs.existsSync(path.join(bin, "Dust.mp4"))).toBe(true)
    await mood("Upbeat").click()
    await delay(1_000)
    expect(await shown()).toEqual([])

    // copied back by hand
    fs.copyFileSync(path.join(away, "Ember.mp4"), path.join(bin, "Ember.mp4"))
    await main.getByText("Look again").click()
    await expect(main.getByTestId("missing_clips")).toHaveCount(0)
    await mood("Upbeat").click()
    await expectShown(["Ember"])

    // also when it's only noticed on the way to the screens
    fs.rmSync(path.join(bin, "Teal Drift.mp4"))
    await mood("Sermon").click()
    await expectShown(["Teal Drift"])
    await fadeOutAll()
    await cell(1, 1).locator(".play").click()
    await expectShown(["Blue flow"])
})

test("The media bin is beside the grid, and its files can be dragged into it", async () => {
    const bin = main.getByTestId("visuals_media_bin")
    const file = (name: string) => bin.locator(".file", { hasText: name })
    const folder = (name: string) => bin.locator(".folder", { hasText: name })
    await main.getByRole("tab", { name: "Faders" }).click()
    await expect(file("Blue flow")).toBeVisible()
    await expect(file("Sunrise")).toHaveCount(0)
    await folder("Ready-made backgrounds").click()
    await expect(file("Sunrise")).toBeVisible()
    await folder("Ready-made effects").click()
    await expect(file("Dust")).toHaveCount(1)
    await folder("Ready-made effects").click()
    await expect(file("Dust")).toHaveCount(0)

    const size = (await file("Sunrise").locator(".picture").boundingBox())!
    expect(size.width / size.height).toBeCloseTo(16 / 9, 1)

    // a picture that isn't a clip yet
    const binPath = path.dirname(await binFile("Sunrise.mp4"))
    const picture = tmpFolder()
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=teal:s=320x180", "-frames:v", "1", path.join(picture, "Welcome picture.png")])
    fs.copyFileSync(path.join(picture, "Welcome picture.png"), path.join(binPath, "Welcome picture.png"))
    // in folders as well
    fs.mkdirSync(path.join(binPath, "Easter", "Good Friday"), { recursive: true })
    fs.copyFileSync(path.join(picture, "Welcome picture.png"), path.join(binPath, "Easter", "Cross.png"))
    fs.copyFileSync(path.join(picture, "Welcome picture.png"), path.join(binPath, "Easter", "Good Friday", "Candles.png"))
    await tab("Show")
    await tab("Visuals")
    await folder("Easter").click()
    await expect(file("Cross")).toBeVisible()
    await folder("Good Friday").click()
    await expect(file("Candles")).toBeVisible()
    await delay(500)
    await screenshot("media-bin-folders")
    await folder("Good Friday").click()
    await folder("Easter").click()
    await expect(file("Cross")).toHaveCount(0)
    // also in closed folders
    await bin.locator(".search").fill("candles")
    await expect(file("Candles")).toBeVisible()
    await bin.locator(".search").fill("welcome")
    await expect(bin.locator(".file")).toHaveCount(1)
    await drag(file("Welcome picture").locator(".play"), cell(4, 1))
    await expect(cell(4, 1)).toContainText("Welcome picture")
    await cell(4, 1).locator(".play").click()
    await expectShown(["Welcome picture"], 4)
    await bin.locator(".search").fill("")
    await delay(500)
    await screenshot("media-bin")

    // in another folder it's still the same clip in the grid
    await drag(file("Welcome picture").locator(".title"), folder("Easter"))
    await expect(file("Welcome picture")).toHaveCount(0)
    expect(fs.existsSync(path.join(binPath, "Easter", "Welcome picture.png"))).toBe(true)
    await fadeOutAll()
    await cell(4, 1).locator(".play").click()
    await expectShown(["Welcome picture"], 4)
    await folder("Easter").click()
    await drag(file("Welcome picture").locator(".title"), folder("Backgrounds").first())
    await folder("Easter").click()
    await expect(file("Welcome picture")).toBeVisible()
    expect(fs.existsSync(path.join(binPath, "Welcome picture.png"))).toBe(true)

    // put it back like it was
    fs.rmSync(path.join(binPath, "Easter"), { recursive: true })
    await fadeOutAll()
    await main.getByRole("tab", { name: "Clips" }).click()
    await main.getByText("Edit grid").click()
    await clip("Welcome picture").locator(".remove button").click()
    await main.locator(".popup").getByText("Yes").click()
    await main.getByText("Done").first().click()
    await expect(cell(4, 1)).not.toContainText("Welcome picture")
})

test("A click on the name of a clip or file shows it in the preview first", async () => {
    const preview = main.getByTestId("slide_preview")
    const previewed = () => preview.locator("[data-testid=visuals_layer_1] [data-path]").evaluateAll((all) => all.map((a) => (a as HTMLElement).dataset.path!.split("/").pop()))
    await cell(1, 1).locator(".play").click()
    await expectShown(["Blue flow"])
    // it stays there until it's closed
    const close = async () => {
        await preview.locator(".tools button").last().click()
        await expect(preview).toHaveCount(0)
    }
    if (await preview.count()) await close()

    await cell(1, 2).locator(".label").click()
    await expect(preview).toBeVisible()
    await expect.poll(previewed).toEqual(["Ember.mp4"])
    await expect(preview).toContainText("second slide text")
    await delay(1_000)
    await screenshot("preview-clip")
    expect(await shown()).toEqual(["Blue flow"])

    await main.getByTestId("slide_preview_go_live").click()
    await expectShown(["Ember"])
    await expect(preview).toHaveCount(0)

    // a file of the media bin goes up like from the library
    await main.getByTestId("visuals_media_bin").locator(".file", { hasText: "Sunrise" }).locator(".title").click()
    await expect(preview.locator("video")).toHaveCount(1)
    expect(await shown()).toEqual(["Ember"])
    await main.keyboard.press("Enter")
    await expectShown([])
    await expect(outputWindow.locator("video[src*=Sunrise]")).toHaveCount(1)

    // and it can be taken back
    await cell(1, 1).locator(".label").click()
    await expect(preview).toBeVisible()
    await close()
    // or started with its picture
    await cell(1, 1).locator(".label").click()
    await expect(preview).toBeVisible()
    await cell(1, 1).locator(".play").click()
    await expect(preview).toHaveCount(0)
    await expectShown(["Blue flow"])
})

async function fadeOutAll() {
    const button = main.locator(".header").getByText("Fade visuals out")
    await button.click()
    await expectShown([])
}
const binFile = async (name: string) => {
    const file = folders
        .map((a) => fs.readdirSync(a.name, { recursive: true, encoding: "utf8" }).map((b) => path.join(a.name, b)))
        .flat()
        .find((a) => a.endsWith(name))
    return file!
}

const styleOf = (index: number) => outputWindow.locator(`[data-testid=visuals_layer_${index}] [data-path]`).last().getAttribute("style")

test("Clips are removed, copied and pasted with a right click", async () => {
    const menu = main.locator(".contextMenu")
    const pick = async (target: Locator, name: string) => {
        await target.click({ button: "right" })
        await menu.getByText(name, { exact: true }).click()
        await expect(menu).toHaveCount(0)
    }
    await cell(1, 1).locator(".play").click()
    await expectShown(["Blue flow"])

    await cell(1, 1).locator(".play").click({ button: "right" })
    await expect(menu.getByText("Remove from the grid")).toBeVisible()
    await delay(300)
    await screenshot("grid-menu")
    // only closes the menu, and doesn't clear the screens
    await main.keyboard.press("Escape")
    await expect(menu).toHaveCount(0)
    await delay(500)
    expect(await shown()).toEqual(["Blue flow"])

    await pick(cell(1, 1).locator(".play"), "Copy")
    await pick(cell(3, 1), "Paste")
    await expect(cell(3, 1)).toContainText("Blue flow")
    await pick(cell(3, 1).locator(".label"), "Remove from the grid")
    await expect(cell(3, 1)).not.toContainText("Blue flow")
    // the screens stay like they are, also when the playing one is removed
    await pick(cell(1, 1).locator(".play"), "Cut")
    await expect(cell(1, 1)).not.toContainText("Blue flow")
    await delay(2_500)
    expect(await shown()).toEqual(["Blue flow"])
    await pick(cell(1, 1), "Paste")
    await expect(cell(1, 1)).toContainText("Blue flow")

    // a whole column or layer
    await pick(cell(1, 1).locator(".play"), "Copy")
    await pick(grid().locator(".column").first(), "Insert a column after this one")
    await pick(cell(1, 2), "Paste")
    await pick(cell(3, 2), "Paste")
    await pick(grid().locator(".column").nth(1), "Remove all clips from this column")
    await main.locator(".popup").getByText("Yes").click()
    await expect(cell(1, 2)).not.toContainText("Blue flow")
    await expect(cell(3, 2)).not.toContainText("Blue flow")
    await expect(cell(1, 1)).toContainText("Blue flow")
    await pick(grid().locator(".column").nth(1), "Remove column")
    await expect(cell(1, 2)).toContainText("Ember")

    // the name of a layer can be changed from its menu
    await pick(layer(4).locator(".strip .name"), "Rename")
    await expect(main.getByTestId("grid_editor").locator("input.edit")).toBeFocused()
    await main.getByText("Done").first().click()
})

test("Build a look with layers, faders and blend modes", async () => {
    test.setTimeout(120_000)
    const slideTo = (name: string, value: number) => settings().getByLabel(name).fill(String(value))
    const fader = (index: number) => layer(index).locator(".fader input")

    // a new column, after the last one
    await main.getByText("Edit grid").click()
    await grid().getByLabel("Add column").click()
    await grid().locator("[data-column]").last().click()
    await main.getByLabel("Name", { exact: true }).fill("Cube party")
    await main.getByLabel("Mood button").check()
    await main.getByText("Done", { exact: true }).click()
    const column = await grid().locator("[data-column]").count()

    await fill(1, column, "Mono Cubes")
    await fill(2, column, "Neon Tunnel")
    await fill(3, column, "White Shapes")
    await cell(1, column).locator(".play").click()
    await expectShown(["Mono Cubes"])
    const [red, green, blue] = await getColor()
    expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThan(6)

    // everything in one color, right away on the screens
    await settings().locator(".tint").nth(2).click()
    await delay(600)
    const tinted = await getColor()
    expect(tinted[2]).toBeGreaterThan(tinted[0] * 1.8)

    await mood("Cube party").click()
    await expectShown(["Mono Cubes"])
    await expectShown(["Neon Tunnel"], 2)
    await expectShown(["White Shapes"], 3)

    // BLEND
    expect(await styleOf(2)).toContain("mix-blend-mode: screen")
    await layer(2).locator("select").selectOption({ label: "Add" })
    await expect.poll(() => styleOf(2)).toContain("mix-blend-mode: plus-lighter")
    await layer(2).locator("select").selectOption({ label: "Screen" })
    await expect.poll(() => styleOf(2)).toContain("mix-blend-mode: screen")

    // FADERS
    const full = await getBrightness()
    await fader(1).fill("0")
    await expect.poll(() => styleOf(1)).toContain("opacity: 0;")
    await fader(2).fill("0")
    await fader(3).fill("0")
    await expect.poll(getBrightness).toBeLessThan(full * 0.4)
    await fader(1).fill("1")
    await fader(2).fill("0.8")
    await fader(3).fill("0.5")
    await expect.poll(() => styleOf(3)).toContain("opacity: 0.5")

    // LOOK of one clip
    await cell(2, column).locator(".label").click()
    await slideTo("Speed", 2)
    await slideTo("Scale", 1.5)
    await slideTo("Blur", 0.2)
    await slideTo("Shift colours", 90)
    await slideTo("Position X", 0.1)
    await expect.poll(() => styleOf(2)).toContain("hue-rotate(90deg)")
    await expect.poll(() => styleOf(2)).toContain("blur(")
    const speed = () => outputWindow.evaluate(() => document.querySelector<HTMLVideoElement>("[data-testid=visuals_layer_2] video")!.playbackRate)
    expect(await speed()).toBeGreaterThan(1.7)
    await slideTo("Blur", 0)

    // HIDE & SOLO
    await layer(2).getByLabel("Hide layer").click()
    await expect.poll(() => styleOf(2)).toContain("opacity: 0;")
    await layer(2).getByLabel("Hide layer").click()
    await expect.poll(() => styleOf(2)).toContain("opacity: 0.8")
    await layer(3).getByLabel("Only show this layer").click()
    await expect.poll(() => styleOf(1)).toContain("opacity: 0;")
    await expect.poll(() => styleOf(3)).toContain("opacity: 0.5")
    await layer(3).getByLabel("Only show this layer").click()
    await expect.poll(() => styleOf(1)).toContain("opacity: 1;")
    await delay(800)
    await screenshot("layers")
    if (SCREENSHOTS) await outputWindow.screenshot({ path: `${SCREENSHOTS}/output-layers.png` })

    // it can be started again as it was
    await main.locator(".header").getByText("Fade visuals out").click()
    await expectShown([])
    await mood("Cube party").click()
    await expectShown(["Mono Cubes"])
    await expect.poll(() => styleOf(2)).toContain("hue-rotate(90deg)")
    expect(await styleOf(1)).toContain("url(")
})

test("Change the grid itself", async () => {
    const columns = grid().locator("[data-column]")
    const count = await columns.count()
    const editor = main.getByTestId("grid_editor")

    // what is live becomes a new column
    await main.getByText("Save as a mood").click()
    await expect(columns).toHaveCount(count + 1)
    await editor.getByLabel("Name", { exact: true }).fill("Saved look")
    await expect(editor.getByLabel("Mood button")).toBeChecked()
    await expect(cell(1, count + 1)).toContainText("Mono Cubes")
    await expect(cell(2, count + 1)).toContainText("Neon Tunnel")
    await expect(cell(3, count + 1)).toContainText("White Shapes")
    await editor.locator("[data-title='Remove column']").click()
    await main.locator(".popup").getByText("Yes", { exact: true }).click()
    await expect(columns).toHaveCount(count)
    await expectShown(["Mono Cubes"])
    await main.getByText("Done", { exact: true }).click()

    // drag a clip to another cell: they switch places
    await cell(1, 1).locator(".play").dragTo(cell(1, 2).locator(".play"))
    await expect(cell(1, 1)).toContainText("Ember")
    await expect(cell(1, 2)).toContainText("Blue flow")
    await cell(1, 1).locator(".play").dragTo(cell(1, 2).locator(".play"))
    await expect(cell(1, 1)).toContainText("Blue flow")

    await main.getByText("Edit grid").click()

    // LAYERS
    await main.getByText("Add layer").click()
    await expect(layer(5)).toBeVisible()
    await layer(5).locator(".name").click()
    await editor.getByLabel("Name", { exact: true }).fill("Logo")
    await editor.getByLabel("Keep playing when a column is started").check()
    await delay(300)
    await screenshot("edit-layer")

    // COLUMNS
    await columns.nth(1).click()
    await editor.locator("[data-title='Insert a column after this one']").click()
    await expect(columns).toHaveCount(count + 1)
    await editor.getByLabel("Name", { exact: true }).fill("Offering")
    await expect(columns.nth(2)).toContainText("Offering")
    await editor.locator("[data-title='Move left']").click()
    await expect(columns.nth(1)).toContainText("Offering")
    await editor.getByLabel("Size").fill("150")
    await delay(300)
    await screenshot("edit-column")
    expect((await columns.first().boundingBox())!.width).toBeCloseTo(150, 0)
    await editor.locator("[data-title='Remove column']").click()
    await expect(columns).toHaveCount(count)
    await main.getByText("Done", { exact: true }).click()

    // a layer that keeps playing
    await fill(5, 1, "Sparkle")
    await cell(5, 1).locator(".play").click()
    await expectShown(["Sparkle"], 5)
    await mood("Sermon").click()
    await expectShown(["Teal Drift"])
    await expectShown(["Sparkle"], 5)

    // the clips in a removed layer stay in the library
    await main.getByText("Edit grid").click()
    await layer(5).locator(".name").click()
    await editor.locator("[data-title='Remove layer']").click()
    await main.locator(".popup").getByText("Yes", { exact: true }).click()
    await expect(layer(5)).toHaveCount(0)
    await expect.poll(() => outputWindow.locator("[data-testid=visuals_layer_5]").count(), { timeout: 10_000 }).toBe(0)
    await expect(effect("Sparkle")).toBeVisible()
    await main.getByText("Done", { exact: true }).click()
})

test("The grid and faders on the iPad", async () => {
    test.setTimeout(120_000)
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
    try {
        await main.getByText("iPad & phone").click()
        const password = /password:?\s*(\d{6})/i.exec(await main.locator(".popup").innerText())?.[1] || ""
        await main.locator(".popup .popup-close").click()
        const iPad = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true })).newPage()
        await iPad.goto("http://localhost:5510/visuals")
        await iPad.getByLabel("Password").fill(password)
        await iPad.getByText("Connect", { exact: true }).tap()

        await iPad.locator(".moods button", { hasText: "Cube party" }).tap()
        await expectShown(["Mono Cubes"])
        await iPad.getByLabel("Layer 2 fader").fill("0.3")
        await expect.poll(() => styleOf(2)).toContain("opacity: 0.3")
        await expect(layer(2).locator(".fader input")).toHaveValue("0.3")

        // FADERS
        await iPad.getByText("Faders", { exact: true }).tap()
        await expect(iPad.locator(".moods")).toBeHidden()
        const column = iPad.locator(".columnButtons button", { hasText: "Cube party" })
        await expect(column).toHaveClass(/on/)
        await expect(column.locator(".number")).toHaveText(((await mood("Cube party").locator(".number").textContent()) || "").trim())
        await expect(iPad.locator(".channelPicture img")).toHaveCount(3, { timeout: 20_000 })
        await iPad.getByLabel("Master fader").fill("0.5")
        await expect.poll(() => outputWindow.getByTestId("visuals_black").getAttribute("style")).toContain("opacity: 0.5;")
        await iPad.getByLabel("Layer 3 fader").fill("0.7")
        await expect.poll(() => styleOf(3)).toContain("opacity: 0.7")
        await delay(1_500)
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-faders.png` })
        await iPad.setViewportSize({ width: 820, height: 1180 })
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-faders-upright.png` })
        // a phone only has the moods
        await iPad.setViewportSize({ width: 393, height: 760 })
        await expect(iPad.locator(".moods")).toBeVisible()
        await expect(iPad.getByTestId("faders")).toBeHidden()
        await iPad.setViewportSize({ width: 1180, height: 820 })
        await iPad.getByLabel("Master fader").fill("1")
        await iPad.locator(".columnButtons button", { hasText: "Sermon" }).tap()
        await expectShown(["Teal Drift"])
        await column.tap()
        await expectShown(["Mono Cubes"])
        await iPad.getByText("Moods and clips").tap()

        await iPad.getByText("Blackout", { exact: true }).tap()
        await expect(iPad.locator(".now")).toContainText("The visuals are black")
        await expect.poll(() => outputWindow.getByTestId("visuals_black").getAttribute("style")).toContain("opacity: 1;")
        await iPad.getByText("Blackout", { exact: true }).tap()
        await expect.poll(() => outputWindow.getByTestId("visuals_black").getAttribute("style")).toContain("opacity: 0;")
        await iPad.getByLabel("Layer 2 fader").fill("1")
        await expectShown(["Neon Tunnel"], 2)
        await iPad.getByText("Layer 2", { exact: true }).tap()
        await iPad.getByLabel("Shift colours").fill("300")
        await expect.poll(() => styleOf(2)).toContain("hue-rotate(300deg)")

        await iPad.locator(".grid .clip", { hasText: "Light Rays" }).first().scrollIntoViewIfNeeded()
        await iPad.locator(".grid .clip", { hasText: "Haze" }).first().tap()
        await expectShown(["Haze"], 2)
        await expectShown(["Mono Cubes"])
        await expect(iPad.locator(".grid img")).toHaveCount(await iPad.locator(".grid .clip div").count(), { timeout: 30_000 })
        await delay(2_500)
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-layers.png` })
        await iPad.setViewportSize({ width: 820, height: 1180 })
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-layers-upright.png` })
        await iPad.setViewportSize({ width: 1180, height: 820 })

        // the row of layer 2 is the third from the top
        await iPad.locator(".row").nth(2).getByText("Clear", { exact: true }).tap()
        await expectShown([], 2)
        await expectShown(["Mono Cubes"])
        await iPad.getByText("Fade visuals out").tap()
        await expectShown([])
    } finally {
        await browser.close()
    }
    await tab("Show")
})

test("Mix with the faders page, and go to black behind the words", async () => {
    test.setTimeout(120_000)
    const faders = main.getByTestId("visuals_faders")
    const channel = (index: number | "master") => main.getByTestId(`channel_${index}`)
    const button = (name: string) => faders.locator("button", { hasText: name })
    const darkness = () => outputWindow.getByTestId("visuals_black").evaluate((a) => Number(getComputedStyle(a).opacity))
    const words = () => expect(outputWindow.locator("body")).toContainText("second slide text")

    await tab("Visuals")
    await main.getByRole("tab", { name: "Faders" }).click()
    await expect(main.getByTestId("clips")).toHaveCount(0)
    await button("Cube party").click()
    await expectShown(["Mono Cubes"])
    await expect(button("Cube party")).toHaveClass(/on/)
    await delay(500)
    await screenshot("faders")

    // NUMBERS & NAMES, the same as in the grid
    const number = ((await mood("Cube party").locator(".number").textContent()) || "").trim()
    await expect(button("Cube party").locator(".number")).toHaveText(number)
    await button("Rename buttons").click()
    await faders.getByLabel(`Name ${number}`, { exact: true }).fill("Big cubes")
    await delay(300)
    await screenshot("faders-rename")
    await main.keyboard.press("Enter")
    await expect(button("Big cubes").locator(".number")).toHaveText(number)
    await expect(mood("Big cubes")).toBeVisible()
    expect(await shown()).toEqual(["Mono Cubes"])
    await button("Rename buttons").click()
    await faders.getByLabel(`Name ${number}`, { exact: true }).fill("Cube party")
    await button("Done").click()

    // LAYERS, also in the grid
    await channel(3).locator("input").fill("0.4")
    await expect.poll(() => styleOf(3)).toContain("opacity: 0.4")
    await expect(layer(3).locator(".fader input")).toHaveValue("0.4")
    await channel(2).getByLabel("Hide layer").click()
    await expect.poll(() => styleOf(2)).toContain("opacity: 0;")
    await channel(2).getByLabel("Hide layer").click()

    // MASTER
    const full = await getBrightness()
    await channel("master").locator("input").fill("0.5")
    await expect.poll(darkness).toBe(0.5)
    await expect.poll(getBrightness).toBeLessThan(full * 0.75)
    await channel("master").locator("input").fill("1")
    await expect.poll(darkness).toBe(0)

    // slowly to black, and right away when it takes too long
    await button("Fade to black").click()
    await expect.poll(darkness, { intervals: [50] }).toBeGreaterThan(0)
    expect(await darkness()).toBeLessThan(0.9)
    await button("Blackout").click()
    await expect.poll(darkness, { timeout: 1_000 }).toBe(1)
    await words()
    await screenshot("faders-black")
    if (SCREENSHOTS) await outputWindow.screenshot({ path: `${SCREENSHOTS}/output-black.png` })

    // another column can be made ready in the dark
    await button("Sermon").click()
    await expectShown(["Teal Drift"])
    expect(await darkness()).toBe(1)
    await button("Blackout").click()
    await expect.poll(darkness, { timeout: 1_000 }).toBe(0)

    // a mood button always brings them back
    await button("Fade to black").click()
    await expect.poll(darkness).toBe(1)
    await expect(main.locator(".header").getByText("Bring visuals back")).toBeVisible()
    await tab("Show")
    await expect(quickMood("Bring visuals back")).toBeVisible()
    await quickMood("Cube party").click()
    await expect.poll(darkness).toBe(0)
    await expect(quickMood("Bring visuals back")).toHaveCount(0)

    // CLEAR BUTTON beside the other ones
    await tab("Visuals")
    await button("Blackout").click()
    await main.locator(".clear button[data-title='Clear visuals']").click()
    await expectShown([])
    await expect.poll(darkness).toBe(0)
    await words()
    await expect(button("Blackout")).toBeDisabled()
    await expect(main.getByText("Bring visuals back")).toHaveCount(0)
    await main.getByRole("tab", { name: "Clips" }).click()
    await expect(main.getByTestId("clips")).toBeVisible()
})

test("The words can go through the visuals, chosen in Settings", async () => {
    test.setTimeout(120_000)
    const settingsWindow = main.getByTestId("settings_window")
    const openScreens = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data: "settings:display_settings" })))
    const flow = (name: string) => main.getByTestId("visuals_flow").getByRole("radio", { name })
    async function choose(name: string) {
        await openScreens()
        await flow(name).click()
        await expect(flow(name)).toHaveAttribute("aria-checked", "true")
        await delay(300)
        await flow(name).scrollIntoViewIfNeeded()
        await screenshot(`flow-${name.split(" ")[0].toLowerCase()}`)
        await settingsWindow.locator(".close, .popup-close, .window-close").first().click()
        await expect(settingsWindow).toHaveCount(0)
    }
    const words = outputWindow.getByTestId("visuals_words")
    const style = (key: "opacity" | "mixBlendMode" | "display" | "transform") => words.evaluate((a, key) => getComputedStyle(a)[key], key)
    /** the numbers of the layers that are drawn after the words */
    const over = () => words.evaluate((a) => [...document.querySelectorAll<HTMLElement>("[data-testid^=visuals_layer_]")].filter((b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).map((b) => b.dataset.testid!.split("_").pop()))
    const picture = async (name: string) => {
        if (SCREENSHOTS) await outputWindow.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
    }
    const input = main.getByTestId("inputs").locator(".clip", { hasText: "Slides" })

    // VISUALS BEHIND THE SLIDES
    await tab("Visuals")
    await mood("Worship").click()
    await expectShown(["Blue flow"])
    expect(await style("display")).toBe("contents")
    expect(await over()).toEqual([])
    await choose("Lyrics through the visuals")
    await choose("Visuals behind the slides")

    // AN INPUT, in another place in each column
    const column = await grid().locator("[data-column]").count()
    await main.getByText("Edit grid", { exact: true }).click()
    for (let i = 0; i < 2; i++) await grid().getByLabel("Add column").click()
    await main.getByText("Done", { exact: true }).click()
    const [under, top] = [column + 1, column + 2]
    // (the other tests change these)
    for (const index of [2, 3]) {
        await layer(index).locator(".fader input").fill("1")
        await layer(index).locator("select").selectOption({ label: "Screen" })
    }
    const play = (index: number) =>
        grid()
            .locator("[data-column]")
            .nth(index - 1)
            .click()

    await fill(1, under, "Blue flow")
    await drag(input.locator(".play"), cell(2, under))
    await expect(cell(2, under)).toContainText("Slides")
    await fill(3, under, "Violet haze")
    await fill(1, top, "Blue flow")
    await cell(4, top).locator(".label").click()
    await input.locator(".play").click()
    await expect(cell(4, top)).toContainText("Slides")

    await play(under)
    await expectShown(["Violet haze"], 3)
    await expect(cell(2, under)).toHaveClass(/live/)
    await expect.poll(over).toEqual(["3", "4"])
    await expect(words).toContainText("slide text")
    await delay(500)
    await screenshot("flow-grid")
    await picture("output-flow-under")

    // a clip that is in both columns keeps playing while the words move
    await outputWindow.evaluate(() => ((document.querySelector("[data-testid=visuals_layer_1] video") as any).isSame = true))
    await play(top)
    await expectShown([], 3)
    await expect.poll(over).toEqual([])
    expect(await outputWindow.evaluate(() => (document.querySelector("[data-testid=visuals_layer_1] video") as any).isSame)).toBe(true)
    expect(await isPlaying()).toBe(true)

    // the video is only seen in the words
    await play(under)
    await cell(1, under).locator(".label").click()
    await layer(1).getByLabel("Clear layer").click()
    await expectShown([])
    await layer(3).locator("select").selectOption({ label: "Multiply" })
    await delay(2_500)
    const [red] = await getColor()
    expect(red).toBeGreaterThan(0.3)
    expect(red).toBeLessThan(60)
    await picture("output-flow-words")

    // the same fader, blend modes & look as a clip
    await layer(2).locator(".fader input").fill("0.5")
    await expect.poll(() => style("opacity")).toBe("0.5")
    await layer(2).locator("select").selectOption({ label: "Difference" })
    await expect.poll(() => style("mixBlendMode")).toBe("difference")
    await cell(2, under).locator(".label").click()
    await expect(settings().getByLabel("Speed")).toHaveCount(0)
    await settings().getByLabel("Scale").fill("1.5")
    await expect.poll(() => style("transform")).toContain("1.5")
    await expect(main.getByTestId("clip_preview").locator("p")).toHaveAttribute("style", /scale\(1\.5/)
    await delay(300)
    await screenshot("flow-look")
    await settings().getByText("Reset").click()
    await layer(2).locator("select").selectOption({ label: "Screen" })
    await layer(2).locator(".fader input").fill("1")

    // black, together with the words
    await main.getByRole("tab", { name: "Faders" }).click()
    const blackout = main.getByTestId("visuals_faders").locator("button", { hasText: "Blackout" })
    await blackout.click()
    await expect.poll(getBrightness).toBeLessThan(0.3)
    await blackout.click()
    await expect.poll(getBrightness).toBeGreaterThan(0.3)
    await main.getByRole("tab", { name: "Clips" }).click()

    // the words are only seen while the input is playing, also when another slide is clicked
    const hint = main.getByTestId("words_hidden")
    await expect(hint).toHaveCount(0)
    await mood("Worship").click()
    await expectShown(["Blue flow"])
    await expect.poll(() => style("opacity")).toBe("0")
    await expect(hint).toBeVisible()
    await screenshot("flow-words-hidden")
    await play(under)
    await expect.poll(() => style("opacity")).toBe("1")
    await expect(hint).toHaveCount(0)
    await fadeOutAll()
    await expect.poll(() => style("opacity")).toBe("0")
    await tab("Show")
    const slide = (index: number) => main.locator(".flowItem.isActive .grid > .main").nth(index)
    await slide(0).click()
    await expect(words).toContainText("first slide text")
    await delay(700)
    expect(await style("opacity")).toBe("0")
    expect(await getBrightness()).toBeLessThan(0.3)
    await slide(1).click()
    await expect(words).toContainText("second slide text")
    await tab("Visuals")

    // AND BACK: the input does nothing
    await play(under)
    await expect.poll(over).toEqual(["3", "4"])
    await choose("Visuals behind the slides")
    await expect.poll(() => style("display")).toBe("contents")
    await expect.poll(over).toEqual([])
    await expect(cell(2, under)).not.toHaveClass(/live/)
    await layer(3).locator("select").selectOption({ label: "Screen" })
    await fadeOutAll()
})

test("A mood on a slide starts when the slide goes live", async () => {
    test.setTimeout(120_000)
    const slide = (index: number) => main.locator(".flowItem.isActive .grid > .main").nth(index)
    const label = (index: number) => slide(index).getByTestId("slide_mood")
    const text = (index: number) => slide(index).locator(".slide.context")

    await tab("Show")
    const fadeOut = quickMood("Fade visuals out")
    if (await fadeOut.isEnabled()) await fadeOut.click()
    await expectShown([])
    await drag(quickMood("Worship"), slide(0))
    await expect(label(0)).toHaveText("Worship")
    // nothing starts yet
    expect(await shown()).toEqual([])
    await text(0).click()
    await expectShown(["Blue flow"])
    await expect(quickMood("Worship")).toHaveAttribute("aria-pressed", "true")

    // another one that is tapped stays on the next slides
    await quickMood("Upbeat").click()
    await expectShown(["Ember"])
    await text(1).click()
    await expect(outputWindow.locator("body")).toContainText("second slide text")
    await delay(2_500)
    expect(await shown()).toEqual(["Ember"])

    // a slide has one mood, and it's removed with a click
    await drag(quickMood("Quiet"), slide(1))
    await drag(quickMood("Sermon"), slide(1))
    await expect(label(1)).toHaveText("Sermon")
    await delay(500)
    await screenshot("slide-moods")
    await text(0).click()
    await expectShown(["Blue flow"])
    await text(1).click()
    await expectShown(["Teal Drift"])
    await label(1).locator("button").click()
    await expect(label(1)).toHaveCount(0)
    await expect(label(0)).toHaveCount(1)

    // ANOTHER SONG: also when it's started from the middle
    await main.locator(".drawer #shows").click()
    await main.getByTestId("library_shows").getByText("All", { exact: true }).click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Second Song")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nthird slide text\n\n[Chorus]\nfourth slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(text(0)).toContainText("third slide text")
    // the right column moves a bit when it's opened
    await delay(1_000)
    await drag(quickMood("Quiet"), slide(0))
    await expect(label(0)).toHaveText("Quiet")
    await text(1).click()
    await expectShown(["Violet haze"])
    await expect(outputWindow.locator("body")).toContainText("fourth slide text")

    // after everything is cleared
    const clearAll = main.locator("button.clearAll", { hasText: /clear all/i }).first()
    await clearAll.click()
    await expectShown([])
    await text(1).click()
    await expectShown(["Violet haze"])

    // it's used instead of a background on the same slide
    await main.locator(".drawer #shows").click()
    await main.getByTestId("library_backgrounds").getByText("Backgrounds", { exact: true }).click()
    await drag(main.getByTestId("media_bin_drop_zone").locator(".selectElem", { hasText: "Ember" }).first(), slide(0))
    await delay(1_000)
    await text(0).click()
    await delay(1_500)
    expect(await shown()).toEqual(["Violet haze"])
    await expect(outputWindow.locator("video:not([data-testid^=visuals_layer] video)")).toHaveCount(0)
    await screenshot("slide-mood-background")
    // and without the mood, the background is back
    await label(0).locator("button").click()
    await text(1).click()
    await text(0).click()
    await expectShown([])
    await clearAll.click()
})

test("Volunteers can change moods, and Clear All removes them", async () => {
    await turnOnVolunteerMode(app, main)
    await quickMood("Upbeat").click()
    await expectShown(["Ember"])
    await delay(800)
    await screenshot("volunteer")
    await main
        .locator("button.clearAll", { hasText: /clear all/i })
        .first()
        .click()
    await expectShown([])
})
