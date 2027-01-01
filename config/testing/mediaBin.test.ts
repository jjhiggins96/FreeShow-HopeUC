import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { turnOnVolunteerMode } from "./volunteerMode"

// Media bin: dropped files are copied into the app's folder & stay available.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.MEDIA_BIN_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
let dataFolder = ""
let sourceFolder = ""
const folders: tmp.DirResult[] = []

function tmpFolder() {
    const folder = tmp.dirSync({ unsafeCleanup: true })
    folders.push(folder)
    return folder.name
}

async function screenshot(name: string) {
    if (SCREENSHOTS) await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: tmpFolder() }
    })

    dataFolder = tmpFolder()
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
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

const zone = () => main.getByTestId("media_bin_drop_zone")
const card = (name: string) => zone().locator(".selectElem", { hasText: name })
const binFiles = () => fs.readdirSync(path.join(dataFolder, "Media Bin")).sort()

function createImage(name: string) {
    const filePath = path.join(sourceFolder, name)
    fs.copyFileSync(path.join(process.cwd(), "public/import-logos/freeshow.webp"), filePath)
    return filePath
}

// 1 second of silence
function createAudio(name: string) {
    const data = Buffer.alloc(44 + 8000, 128)
    data.write("RIFF", 0)
    data.writeUInt32LE(36 + 8000, 4)
    data.write("WAVEfmt ", 8)
    data.writeUInt32LE(16, 16)
    data.writeUInt16LE(1, 20)
    data.writeUInt16LE(1, 22)
    data.writeUInt32LE(8000, 24)
    data.writeUInt32LE(8000, 28)
    data.writeUInt16LE(1, 32)
    data.writeUInt16LE(8, 34)
    data.write("data", 36)
    data.writeUInt32LE(8000, 40)
    const filePath = path.join(sourceFolder, name)
    fs.writeFileSync(filePath, data)
    return filePath
}

/** real files, with paths, as if they were dragged from Finder */
async function dragFiles(paths: string[], events: string[], selector = "[data-testid=media_bin_drop_zone] .grid") {
    await main.evaluate(() => {
        document.querySelector("#testFiles")?.remove()
        const input = document.createElement("input")
        Object.assign(input, { id: "testFiles", type: "file", multiple: true })
        document.body.append(input)
    })
    await main.locator("#testFiles").setInputFiles(paths)
    await main.evaluate(
        ({ events, selector }) => {
            const dataTransfer = new DataTransfer()
            const files = document.querySelector<HTMLInputElement>("#testFiles")!.files!
            ;[...files].forEach((file) => dataTransfer.items.add(file))
            events.forEach((type) => document.querySelector(selector)!.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })))
        },
        { events, selector }
    )
}

test("Files dropped in the media drawer are kept in the media bin", async () => {
    await main.locator(".drawer #shows").click()
    await main.getByTestId("library_media").click()
    await zone().getByText("Media bin", { exact: true }).click()
    await expect(zone()).toContainText("Drag images, videos and audio here")
    await screenshot("empty")

    const image = createImage("welcome.webp")
    const audio = createAudio("walk-in.wav")
    const text = path.join(sourceFolder, "notes.txt")
    fs.writeFileSync(text, "text")

    await dragFiles([image], ["dragover"])
    await expect(zone()).toContainText("Drop to add to the media bin")
    await screenshot("drag")

    await dragFiles([image, audio, text], ["dragover", "drop"])
    await expect(card("welcome")).toBeVisible()
    await expect(card("walk-in")).toBeVisible()
    await expect(main.locator("body")).toContainText("notes.txt")
    expect(binFiles()).toEqual(["walk-in.wav", "welcome.webp"])
    await delay(1_500)
    await screenshot("files")

    // the bin has its own copy
    fs.rmSync(image)
    await card("welcome").locator(".over").click()
    await expect.poll(() => main.evaluate(() => document.querySelectorAll('[data-testid="media_bin_drop_zone"] .main.active').length)).toBe(1)

    // a click on the name only shows it in the preview
    const active = () => main.evaluate(() => document.querySelectorAll('[data-testid="media_bin_drop_zone"] .main.active').length)
    await delay(900)
    await card("welcome").locator(".over").click()
    await expect.poll(active).toBe(0)
    await card("welcome").locator(".label").click()
    await expect(main.getByTestId("slide_preview").locator("img").first()).toBeVisible()
    expect(await active()).toBe(0)
    await delay(900)
    await main.getByTestId("slide_preview_go_live").click()
    await expect.poll(active).toBe(1)
    await expect(main.getByTestId("slide_preview")).toHaveCount(0)

    // the sidebar works too, and files are added from any media tab
    await zone().getByText("Online", { exact: true }).click()
    await dragFiles([createImage("offering.webp")], ["dragover", "drop"], "[data-testid=media_bin_drop_zone] .categories")
    await expect(card("offering")).toBeVisible()
    expect(binFiles()).toEqual(["offering.webp", "walk-in.wav", "welcome.webp"])

    // images dragged inside the app are not added again
    await main.evaluate(() => document.querySelector("[data-testid=media_bin_drop_zone] .card")!.dispatchEvent(new DragEvent("dragstart", { bubbles: true })))
    await dragFiles([createImage("internal.webp")], ["dragover", "drop"])
    await main.evaluate(() => window.dispatchEvent(new DragEvent("dragend")))
    await delay(500)
    expect(binFiles()).not.toContain("internal.webp")
})

test("Remove files, and add files in service mode", async () => {
    await app.evaluate(({ shell }) => {
        // no trash in the test environment
        shell.trashItem = async (filePath: string) => process.getBuiltinModule("fs").rmSync(filePath)
    })

    await card("offering").click({ button: "right" })
    await main.locator(".contextMenu").getByText("Remove from media bin").click()
    await main.locator(".popup").getByText("Yes", { exact: true }).click()
    await expect(card("offering")).toHaveCount(0)
    expect(binFiles()).toEqual(["walk-in.wav", "welcome.webp"])

    await turnOnVolunteerMode(app, main)
    await dragFiles([createImage("volunteer.webp")], ["dragover", "drop"])
    await expect(card("volunteer")).toBeVisible()
    await delay(1_000)
    await screenshot("service-mode")
})
