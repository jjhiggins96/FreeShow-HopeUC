import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { turnOffVolunteerMode, turnOnVolunteerMode } from "./volunteerMode"

// Scrolling through the whole event in the main area (ServiceFlow.svelte).
// Requires a build: npm run build

const SCREENSHOTS = process.env.FLOW_SCREENSHOTS || ""
const SONGS = ["Welcome Home", "Great Joy", "Morning Light", "Steady Ground", "Open Hands"]
const SLIDES = 8

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const storeFolder = folders[1].name

const videoFile = path.join(folders[2].name, "Countdown.webm")

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const flow = () => main.getByTestId("service_flow")
const item = (index: number) => flow().locator(`[data-flow-index="${index}"]`)
const slides = (index: number) => item(index).locator(".grid > .main")
const listItem = (name: string) => main.locator("#projectArea").getByText(name, { exact: true })
const scrollTop = () => flow().evaluate((a) => a.scrollTop)
const scrollTo = (index: number) => item(index).evaluate((a) => a.closest(".flow")!.scrollTo({ top: (a as HTMLElement).offsetTop, behavior: "instant" as any }))
const live = async () => {
    const texts = await Promise.all(
        app
            .windows()
            .filter((w) => w !== main && w.url().includes("index.html"))
            .map((w) => w.locator("body").innerText())
    )
    return texts.join(" ").replace(/\s+/g, " ")
}

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(900)
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${folders[0].name}`, ...(SCREENSHOTS ? ["--force-device-scale-factor=2"] : [])],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(async ({ dialog }, folder) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })
        dialog.showOpenDialogSync = (): any => [folder]
    }, folders[2].name)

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

const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((a) => (a.isDirectory() ? files(path.join(dir, a.name)) : [path.join(dir, a.name)]))
const findFile = (name: string) => [...files(storeFolder), ...files(folders[2].name)].find((a) => path.basename(a) === name)!
const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"))
function changeFile(name: string, change: (data: any) => void) {
    const matches = [...files(storeFolder), ...files(folders[2].name)].filter((a) => path.basename(a) === name)
    matches.forEach((file) => {
        const data = read(file)
        change(data)
        fs.writeFileSync(file, JSON.stringify(data))
    })
}

/** a short video to test with */
async function recordVideo() {
    const data = await main.evaluate(async () => {
        const canvas = document.createElement("canvas")
        canvas.width = 640
        canvas.height = 360
        const context = canvas.getContext("2d")!
        const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" })
        const parts: Blob[] = []
        recorder.ondataavailable = (e) => parts.push(e.data)
        const stopped = new Promise((resolve) => (recorder.onstop = resolve))
        recorder.start()
        for (let i = 0; i < 60; i++) {
            context.fillStyle = `hsl(${i * 6} 60% 40%)`
            context.fillRect(0, 0, 640, 360)
            await new Promise((resolve) => setTimeout(resolve, 50))
        }
        recorder.stop()
        await stopped
        const bytes = new Uint8Array(await new Blob(parts).arrayBuffer())
        return btoa(Array.from(bytes, (a) => String.fromCharCode(a)).join(""))
    })
    fs.writeFileSync(videoFile, Buffer.from(data, "base64"))
}

/** sections: Welcome (0), Worship (2), Message (6). Songs: 1, 3, 4, 5, 8. Image: 7. The first song again, with another arrangement: 9. Video: 10 */
function addService() {
    const showFile = findFile("Flow Test.show")
    const [originalId, original] = read(showFile)
    const list = read(findFile("shows.json"))

    const image = path.join(folders[2].name, "Notices.svg")
    fs.writeFileSync(image, `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="#28506e"/><text x="960" y="580" font-size="160" fill="white" text-anchor="middle" font-family="sans-serif">Notices</text></svg>`)

    const lyrics = ["You were there before the dawn", "Every road has led me on", "Now I lift my voice and sing", "All the earth will hear it ring", "When the night is closing in", "Still your mercy draws me in", "Hold me steady, hold me near", "Every shadow disappears"]
    SONGS.forEach((name, songIndex) => {
        const show = JSON.parse(JSON.stringify(original))
        show.name = name
        const layout: any = Object.values(show.layouts)[0]
        const template: any = show.slides[layout.slides[0].id]
        show.slides = {}
        layout.slides = []
        for (let i = 0; i < SLIDES; i++) {
            const slide = JSON.parse(JSON.stringify(template))
            slide.globalGroup = i % 4 < 2 ? "verse" : "chorus"
            const text = slide.items.find((a: any) => a.lines).lines
            text.splice(1)
            text[0].text = [{ ...text[0].text[0], value: `${lyrics[i]} ${songIndex + 1}-${i + 1}` }]
            show.slides[`s${i}`] = slide
            layout.slides.push({ id: `s${i}` })
        }
        if (songIndex === 0) {
            show.layouts = { full: layout, short: { ...layout, name: "Short", slides: [{ id: "s4" }, { id: "s5" }, { id: "s6" }] } }
            show.settings.activeLayout = "full"
        }
        fs.writeFileSync(path.join(path.dirname(showFile), `${name}.show`), JSON.stringify([`song${songIndex}`, show]))
        list[`song${songIndex}`] = { ...(list[originalId] || Object.values(list)[0]), name }
    })
    fs.writeFileSync(findFile("shows.json"), JSON.stringify(list))

    changeFile("projects.json", (data) => {
        const projects = data.projects || data
        const project: any = Object.values(projects).find((a: any) => a.shows?.some((show: any) => show.id === originalId))
        if (!project) return
        project.name = "Sunday Morning"
        const song = (i: number) => ({ id: `song${i}`, type: "show" })
        const section = (id: string, name: string, color: string, more = {}) => ({ id, type: "section", name, color, ...more })
        project.shows = [section("sec0", "Pre Service", "#4a90d9", { data: { time: "09:30" } }), { ...song(0), layout: "full" }, section("sec1", "Praise & Worship", "#d98b4a", { notes: "Band on stage two minutes before" }), song(1), song(2), song(3), section("sec2", "Preach", "#6fbf73"), { id: image, name: "Notices", type: "image" }, song(4), { ...song(0), layout: "short" }, { id: videoFile, name: "Countdown", type: "video" }]
    })
}

test.beforeAll(async () => {
    await launch()
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Flow Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(2)
    await main.keyboard.press("Control+s")
    await delay(2_000)
    await recordVideo()
    await quit()

    addService()
    await launch()
    await expect(flow()).toBeVisible({ timeout: 30_000 })
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("Every section and item is in one scroll", async () => {
    await expect(flow().locator(".flowItem")).toHaveCount(11)
    await expect(flow().locator("h3")).toHaveText(["Pre Service", "Praise & Worship", "Preach"])
    await expect(flow().locator(".grid > .main")).toHaveCount(SONGS.length * SLIDES + 3)

    // the first song is opened, with the section heading above it
    await expect(item(1)).toHaveClass(/isActive/)
    await scrollTo(0)
    await screenshot("top")

    // scroll with the mouse
    await flow().hover()
    let previous = -1
    while ((await scrollTop()) !== previous) {
        previous = await scrollTop()
        await main.mouse.wheel(0, 700)
        await delay(150)
    }
    await expect(item(10).locator("video").first()).toBeInViewport()
    await expect(slides(9).last()).toContainText("1-7")

    // this does not open or show anything
    await expect(item(1)).toHaveClass(/isActive/)
    expect(await live()).not.toContain("-")
    await screenshot("bottom")
})

test("Pressing a slide in another song shows it, and does not move the list", async () => {
    await scrollTo(2)
    await delay(500)
    await screenshot("middle")
    const before = await scrollTop()
    await slides(3).nth(1).click()

    await expect(slides(3).nth(1)).toHaveClass(/active/)
    await expect(item(3)).toHaveClass(/isActive/)
    await expect.poll(live).toContain("2-2")
    await delay(800)
    expect(Math.abs((await scrollTop()) - before)).toBeLessThan(3)
    await expect(flow().locator(".grid > .main.active")).toHaveCount(1)
})

test("The keyboard continues from the live slide into the next song", async () => {
    // scroll away, the list comes back when changing slides
    await scrollTo(8)
    await main.keyboard.press("ArrowRight")
    await expect.poll(live).toContain("2-3")
    await expect(slides(3).nth(2)).toBeInViewport()

    for (let i = 4; i <= SLIDES; i++) {
        await main.keyboard.press("ArrowRight")
        await expect.poll(live).toContain(`2-${i}`)
    }
    // first opened, then shown
    await main.keyboard.press("ArrowRight")
    await expect(item(4)).toHaveClass(/isActive/)
    await expect(slides(4).first()).toBeInViewport()
    await delay(300)
    await main.keyboard.press("ArrowRight")
    await expect.poll(live).toContain("3-1")
})

test("Pressing an item in the event list scrolls to it", async () => {
    await listItem("Open Hands").click()
    await expect(slides(8).first()).toBeInViewport()
    await expect(item(8)).toHaveClass(/isActive/)

    // also if it is already opened
    await scrollTo(0)
    await expect(slides(8).first()).not.toBeInViewport()
    await listItem("Open Hands").click()
    await expect(slides(8).first()).toBeInViewport()

    await listItem("Praise & Worship").click()
    await expect(flow().getByText("Praise & Worship")).toBeInViewport()
    // nothing new is shown
    expect(await live()).toContain("3-1")
})

test("The slide size slider changes the slides of every song", async () => {
    const slider = main.getByTestId("slide_size").locator("input")
    const width = async (index: number) => (await slides(index).first().boundingBox())!.width
    const [before, size] = [await width(3), await slider.inputValue()]
    expect(await width(8)).toBeCloseTo(before, 0)

    await slider.fill("4")
    await expect.poll(() => width(3)).toBeLessThan(before * 0.8)
    expect(await width(8)).toBeCloseTo(await width(3), 0)

    await slider.fill(size)
    await expect.poll(() => width(8)).toBeCloseTo(before, 0)
})

test("A picture is shown with one click", async () => {
    await scrollTo(6)
    await expect(item(7).locator("img").first()).toBeVisible()
    await screenshot("image")
    const before = await scrollTop()
    await item(7).locator(".media").click()
    await expect(item(7)).toHaveClass(/isActive/)
    await expect.poll(() => Promise.all(app.windows().filter((w) => w !== main && w.url().includes("index.html")).map((w) => w.locator('img[src*="Notices"]').count())).then((a) => a.some(Boolean))).toBe(true)
    expect(Math.abs((await scrollTop()) - before)).toBeLessThan(3)
})

test("A video waits until it's pressed, and has its controls when opened", async () => {
    await scrollTo(10)
    const video = item(10).locator("video").first()
    await delay(1_500)
    expect(await video.evaluate((a: HTMLVideoElement) => a.paused)).toBe(true)
    await expect(item(10).locator(".row")).toHaveCount(0)

    await item(10).locator(".media").click()
    await expect(item(10)).toHaveClass(/isActive/)
    await expect.poll(() => Promise.all(app.windows().filter((w) => w !== main && w.url().includes("index.html")).map((w) => w.locator('video[src*="Countdown"]').count())).then((a) => a.some(Boolean))).toBe(true)
    await screenshot("video")
    await main.getByText("Clear all").first().click()
    await expect(item(10).locator(".row").first()).toBeVisible()
})

test("Menus change the song that was pressed", async () => {
    await scrollTo(5)
    await slides(4).last().click({ modifiers: ["Control"] })
    await slides(5).nth(1).click({ modifiers: ["Control"] })
    // only slides in one song can be selected
    await expect(flow().locator(".selectElem.isSelected")).toHaveCount(1)
    await main.keyboard.press("Escape")

    await slides(5).nth(1).locator(".slide").first().click({ button: "right" })
    await screenshot("menu")
    await main.locator(".contextMenu").getByText("Disable", { exact: false }).first().click()
    await expect(slides(5).nth(1).locator(".slide.disabled")).toHaveCount(1)
    await expect(flow().locator(".slide.disabled")).toHaveCount(1)
})

test("Sections can be changed", async () => {
    await scrollTo(6)
    await flow().getByText("Preach").click()
    await item(6).locator(".buttons button").last().click()
    await item(6).locator("#sectionTitle input").fill("Sermon")
    await screenshot("edit-section")
    await item(6).locator(".buttons button").last().click()
    await expect(flow().locator("h3").last()).toHaveText("Sermon")
    await expect(listItem("Sermon")).toBeVisible()
})

test("The same song can be there twice, with different arrangements", async () => {
    await scrollTo(9)
    await expect(slides(9)).toHaveCount(3)
    await slides(9).nth(1).click()
    await expect.poll(live).toContain("1-6")
    await expect(slides(9).nth(1)).toHaveClass(/active/)
    await expect(flow().locator(".grid > .main.active")).toHaveCount(1)
    await expect(slides(1)).toHaveCount(SLIDES)

    await scrollTo(1)
    await slides(1).nth(1).click()
    await expect.poll(live).toContain("1-2")
    await expect(slides(9)).toHaveCount(3)
    await expect(flow().locator(".grid > .main.active")).toHaveCount(1)
})

test("Slides can't be dropped into the wrong song", async () => {
    await scrollTo(3)
    const texts = (index: number) => slides(index).allInnerTexts()
    await slides(4).nth(2).scrollIntoViewIfNeeded()
    await delay(500)
    const before = [await texts(3), await texts(4)]
    await slides(3).last().dragTo(slides(4).nth(2))
    await delay(500)
    expect([await texts(3), await texts(4)]).toEqual(before)
})

test("A picture is added to the slide it's dropped on", async () => {
    // another song is opened
    await listItem("Welcome Home").first().click()
    await delay(800)
    await scrollTo(5)
    await expect(item(5)).not.toHaveClass(/isActive/)
    const file = "file://" + path.join(folders[2].name, "Notices.svg")
    await slides(5)
        .nth(3)
        .locator(".selectElem")
        .evaluate((elem, url) => {
            const dataTransfer = new DataTransfer()
            dataTransfer.setData("text/uri-list", url)
            elem.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }))
        }, file)
    await expect(slides(5).nth(3).locator(".background:not(.ghost)")).toHaveCount(1)
    await expect(flow().locator(".grid > .main .background:not(.ghost)")).toHaveCount(1)
})

test("Volunteer mode has the whole event too, and it's all there afterwards", async () => {
    await turnOnVolunteerMode(app, main)
    await expect(main.locator(".focusId")).toHaveCount(11)
    const song = main.locator(".focusId").nth(4)
    await expect(song).toContainText("3-1")
    await song.locator(".grid > .main").nth(1).click()
    await expect.poll(live).toContain("3-2")
    await main.keyboard.press("ArrowRight")
    await expect.poll(live).toContain("3-3")

    await turnOffVolunteerMode(app, main)
    await expect(flow().locator(".flowItem")).toHaveCount(11)
    // still on the screens
    await expect(slides(4).nth(2)).toHaveClass(/active/)
    expect(await live()).toContain("3-3")
})
