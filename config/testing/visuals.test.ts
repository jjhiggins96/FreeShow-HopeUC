import { expect, test, type Page } from "@playwright/test"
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
const mood = (name: string) => main.getByTestId("moods").locator("button", { hasText: name })
const clip = (name: string) => main.getByTestId("clips").locator(".clip", { hasText: name })
const quickMood = (name: string) => main.getByTestId("mood_buttons").locator("button", { hasText: name })

/** names of the clips that can be seen on the actual screen */
const shown = (index = 1) =>
    outputWindow.evaluate((index) => {
        const layer = document.querySelector<HTMLElement>(`[data-testid=visuals_layer_${index}]`)
        if (!layer) return []
        return [...layer.querySelectorAll<HTMLElement>("[data-path]")].filter((a) => Number(getComputedStyle(a).opacity) > 0.99).map((a) => a.dataset.path!.split(/[\\/]/).pop()!.split(".")[0])
    }, index)
const expectShown = (names: string[]) => expect.poll(() => shown(), { timeout: 10_000 }).toEqual(names)
const isPlaying = () => outputWindow.evaluate(() => [...document.querySelectorAll<HTMLVideoElement>("[data-testid^=visuals_layer] video")].some((a) => !a.paused && a.currentTime > 0))

async function dropFiles(paths: string[]) {
    await main.evaluate(() => {
        document.querySelector("#testFiles")?.remove()
        const input = document.createElement("input")
        Object.assign(input, { id: "testFiles", type: "file", multiple: true, hidden: true })
        document.body.append(input)
    })
    await main.locator("#testFiles").setInputFiles(paths)
    await main.evaluate(() => {
        const dataTransfer = new DataTransfer()
        ;[...document.querySelector<HTMLInputElement>("#testFiles")!.files!].forEach((file) => dataTransfer.items.add(file))
        const page = document.querySelector("[data-testid=visuals_page]")!
        ;["dragover", "drop"].forEach((type) => page.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })))
    })
}

test("Set up moods, and change the visuals behind the words", async () => {
    test.setTimeout(120_000)

    await slides().nth(0).click()
    await tab("Visuals")
    await expect(mood("Worship")).toBeVisible()
    await screenshot("empty")

    // ADD CLIPS
    await dropFiles([createClip("Blue flow", ["0x04103a", "0x1f6feb", "0x0a2a6e", "0x7fd4ff"]), createClip("Ember", ["0x2a0500", "0xe8590c", "0x7a1500", "0xffc078"]), createClip("Violet haze", ["0x12002e", "0x8957e5", "0x3b0a6b", "0xf0a6ff"]), createClip("Forest light", ["0x001a10", "0x2da44e", "0x0b4f3a", "0xd3f9a0"])])
    await expect(main.getByTestId("clips").locator(".clip")).toHaveCount(4)

    // SET UP, without changing the screens
    await main.getByText("Set up moods").click()
    for (const [name, file] of [
        ["Worship", "Blue flow"],
        ["Upbeat", "Ember"],
        ["Prayer", "Violet haze"]
    ]) {
        await mood(name).click()
        await clip(file).locator(".play").click()
        await expect(clip(file)).toHaveClass(/selected/)
    }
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
    await clip("Forest light").locator(".play").click()
    await expectShown(["Forest light"])
    await expect(clip("Forest light")).toHaveClass(/live/)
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
    await main.getByTestId("library_media").click()
    const zone = main.getByTestId("media_bin_drop_zone")
    await zone.getByText("Media bin", { exact: true }).click()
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
        await expect(iPad.locator(".clips img")).toHaveCount(4, { timeout: 20_000 })

        // what the computer does shows on the iPad
        await mood("Worship").click()
        await expect(button(iPad, "Worship")).toHaveClass(/live/)
        await iPad.locator(".clips button", { hasText: "Forest light" }).tap()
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
        await expect(phone.locator(".clips")).toBeHidden()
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
        const attempts = ["VISUALS_MOOD", "VISUALS_CLIP", "VISUALS_THUMBNAIL", "OUTPUT_FRAME"].map((channel) => messages.find((a) => a.channel === channel))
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

const expectEffects = (names: string[]) => expect.poll(() => shown(2), { timeout: 10_000 }).toEqual(names)

/** 0 (black) to 255 */
async function getBrightness() {
    const image = (await outputWindow.screenshot({ type: "jpeg" })).toString("base64")
    return main.evaluate(async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 36 })
        const context = canvas.getContext("2d")!
        context.drawImage(img, 0, 0, 64, 36)
        const { data } = context.getImageData(0, 0, 64, 36)
        return data.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0) / (64 * 36 * 3)
    }, "data:image/jpeg;base64," + image)
}

test("The ready-made clips fill the empty moods, and effects go on top", async () => {
    test.setTimeout(120_000)
    await tab("Visuals")
    await main.getByText("Add ready-made clips").click()
    const effect = (name: string) => main.getByTestId("effects").locator(".clip", { hasText: name })
    await expect(main.getByTestId("clips").locator(".clip")).toHaveCount(4 + 18, { timeout: 30_000 })
    await expect(main.getByTestId("effects").locator(".clip")).toHaveCount(8)
    await expect(main.getByText("Add ready-made clips")).toHaveCount(0)

    // a mood can have an effect
    await mood("Welcome").click()
    await expectShown(["Rainbow Waves"])
    await expectEffects(["Confetti"])
    await expect(effect("Confetti")).toHaveClass(/live/)
    await expect(outputWindow.locator("body")).toContainText("second slide text")
    await expect(main.locator(".mood img, .clip img")).toHaveCount(5 + 22 + 8, { timeout: 30_000 })
    await delay(1_500)
    await screenshot("ready-made")
    if (SCREENSHOTS) await outputWindow.screenshot({ path: `${SCREENSHOTS}/output-welcome.png` })

    // moods without one remove it
    await mood("Sermon").click()
    await expectShown(["Teal Drift"])
    await expectEffects([])

    // the black of an effect is see-through
    await clip("Sunrise").locator(".play").click()
    await expectShown(["Sunrise"])
    const before = await getBrightness()
    await effect("Dust").locator(".play").click()
    await expectEffects(["Dust"])
    expect(before).toBeGreaterThan(60)
    expect(await getBrightness()).toBeGreaterThan(before * 0.9)

    // it stays when the clip changes, and is removed with another click
    await clip("Mono Cubes").locator(".play").click()
    await expectShown(["Mono Cubes"])
    await expectEffects(["Dust"])
    await effect("Dust").locator(".play").click()
    await expectEffects([])
    await expectShown(["Mono Cubes"])

    // choose one for a mood
    await main.getByText("Set up moods").click()
    await mood("Sermon").click()
    await expect(clip("Teal Drift")).toHaveClass(/selected/)
    await effect("Bokeh").locator(".play").click()
    await expect(effect("Bokeh")).toHaveClass(/selected/)
    await expect(clip("Teal Drift")).toHaveClass(/selected/)
    await main.getByText("Done", { exact: true }).click()
    await mood("Sermon").click()
    await expectEffects(["Bokeh"])
    await expectShown(["Teal Drift"])

    // from the iPad
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
    try {
        await main.getByText("iPad & phone").click()
        const password = /password:?\s*(\d{6})/i.exec(await main.locator(".popup").innerText())?.[1] || ""
        await main.locator(".popup .popup-close").click()
        const iPad = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true })).newPage()
        await iPad.goto("http://localhost:5510/visuals")
        await iPad.getByLabel("Password").fill(password)
        await iPad.getByText("Connect", { exact: true }).tap()
        const iPadEffect = (name: string) => iPad.locator(".effects button", { hasText: name })
        await expect(iPadEffect("Bokeh")).toHaveClass(/live/)
        await iPad.locator(".moods button", { hasText: "Welcome" }).tap()
        await expectEffects(["Confetti"])
        await iPadEffect("White Shapes").tap()
        await expect.poll(() => shown(3), { timeout: 10_000 }).toEqual(["White Shapes"])
        await expectEffects(["Confetti"])
        await expect(iPad.locator(".clip img")).toHaveCount(22 + 8, { timeout: 30_000 })
        await delay(2_500)
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-ready-made.png` })
        await iPad.getByText("Fade visuals out").tap()
        await expectEffects([])
        await expectShown([])
    } finally {
        await browser.close()
    }
})

/** average of the red, green and blue on the actual screen */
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

test("Build a look with layers, and save it as a mood", async () => {
    test.setTimeout(150_000)
    const layer = (index: number) => main.getByTestId(`layer_${index}`)
    const settings = main.getByTestId("layer_settings")
    const styleOf = (index: number) => outputWindow.locator(`[data-testid=visuals_layer_${index}] [data-path]`).last().getAttribute("style")
    const slideTo = (name: string, value: number) => settings.getByLabel(name).fill(String(value))
    const effect = (name: string) => main.getByTestId("effects").locator(".clip", { hasText: name })

    // one clip in each layer
    await layer(1).locator(".select").click()
    await clip("Mono Cubes").locator(".play").click()
    await expectShown(["Mono Cubes"])
    const [red, green, blue] = await getColor()
    expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThan(6)

    // everything in one color, right away on the screens
    await settings.locator(".tint").nth(2).click()
    await delay(600)
    const tinted = await getColor()
    expect(tinted[2]).toBeGreaterThan(tinted[0] * 1.8)

    await layer(2).locator(".select").click()
    await clip("Neon Tunnel").locator(".play").click()
    await expect.poll(() => shown(2), { timeout: 10_000 }).toEqual(["Neon Tunnel"])
    await expectShown(["Mono Cubes"])
    expect(await styleOf(2)).toContain("mix-blend-mode: screen")
    await layer(2).locator("select").selectOption("difference")
    await expect.poll(() => styleOf(2)).toContain("mix-blend-mode: difference")
    await layer(2).locator("select").selectOption("screen")

    await slideTo("Speed", 2)
    await slideTo("Zoom", 1.5)
    await slideTo("Blur", 0.2)
    await slideTo("Shift colours", 90)
    await expect.poll(() => styleOf(2)).toContain("hue-rotate(90deg)")
    await expect.poll(() => styleOf(2)).toContain("blur(")
    const speed = () => outputWindow.evaluate(() => document.querySelector<HTMLVideoElement>("[data-testid=visuals_layer_2] video")!.playbackRate)
    expect(await speed()).toBeGreaterThan(1.7)

    await layer(1).locator(".select").click()
    await effect("White Shapes").locator(".play").click()
    await expect.poll(() => shown(3), { timeout: 10_000 }).toEqual(["White Shapes"])
    await layer(3).locator(".opacity").fill("0.5")
    await expect.poll(() => styleOf(3)).toContain("opacity: 0.5")

    // hide & show
    await layer(2).locator("[data-title='Hide layer']").first().click()
    await expect.poll(() => styleOf(2)).toContain("opacity: 0;")
    await layer(2).locator("[data-title='Show layer']").first().click()
    await expect.poll(() => styleOf(2)).toContain("opacity: 1;")
    await layer(2).locator(".select").click()
    await slideTo("Blur", 0)
    await delay(800)
    await screenshot("layers")
    if (SCREENSHOTS) await outputWindow.screenshot({ path: `${SCREENSHOTS}/output-layers.png` })

    // SAVE
    await main.getByText("Save as a mood").click()
    await main.getByLabel("Name", { exact: true }).fill("Cube party")
    await expect(main.getByTestId("mood_preview").locator("video")).toHaveCount(3)

    // changes to the mood stay off the screens
    await slideTo("Shift colours", 200)
    await delay(500)
    expect(await styleOf(2)).toContain("hue-rotate(90deg)")
    await screenshot("layers-setup")
    await main.getByText("Done", { exact: true }).click()

    // it can be started again, as it was saved
    await main.locator(".header").getByText("Fade visuals out").click()
    await expectShown([])
    await mood("Cube party").click()
    await expectShown(["Mono Cubes"])
    await expect.poll(() => styleOf(2)).toContain("hue-rotate(200deg)")
    expect(await styleOf(1)).toContain("url(")

    // from the iPad
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
    try {
        await main.getByText("iPad & phone").click()
        const password = /password:?\s*(\d{6})/i.exec(await main.locator(".popup").innerText())?.[1] || ""
        await main.locator(".popup .popup-close").click()
        const iPad = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true })).newPage()
        await iPad.goto("http://localhost:5510/visuals")
        await iPad.getByLabel("Password").fill(password)
        await iPad.getByText("Connect", { exact: true }).tap()
        await iPad.locator(".tab", { hasText: "Layer 2" }).tap()
        await iPad.getByLabel("Shift colours").fill("300")
        await expect.poll(() => styleOf(2)).toContain("hue-rotate(300deg)")
        await iPad.locator(".clips button", { hasText: "Triangles" }).tap()
        await expect.poll(() => shown(2), { timeout: 10_000 }).toEqual(["Triangles"])
        await expectShown(["Mono Cubes"])
        await expect(iPad.locator(".clip img")).toHaveCount(22 + 8, { timeout: 30_000 })
        await delay(2_500)
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-layers.png` })
        await iPad.setViewportSize({ width: 820, height: 1180 })
        if (SCREENSHOTS) await iPad.screenshot({ path: `${SCREENSHOTS}/ipad-layers-upright.png` })
        await iPad.getByText("Empty", { exact: true }).tap()
        await expect.poll(() => shown(2), { timeout: 10_000 }).toEqual([])
        await expectShown(["Mono Cubes"])
    } finally {
        await browser.close()
    }
    await layer(1).locator(".select").click()
    await tab("Show")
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
