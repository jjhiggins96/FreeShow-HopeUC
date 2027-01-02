import { expect, test, type Page } from "@playwright/test"
import fs from "fs"
import path from "path"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { turnOffVolunteerMode, turnOnVolunteerMode } from "./volunteerMode"

// Main layout: Bibles is a page in the top bar, timers & actions are in the right column.
// Requires a build: npm run build

const SCREENSHOTS = process.env.LAYOUT_SCREENSHOTS || ""

let app: ElectronApplication
let storeFolder = ""
let userDataFolder = ""
let main: Page
let outputWindow: Page
const folders: tmp.DirResult[] = []

function tmpFolder() {
    const folder = tmp.dirSync({ unsafeCleanup: true })
    folders.push(folder)
    return folder.name
}

async function screenshot(name: string) {
    // let animations finish
    if (SCREENSHOTS) await main.waitForTimeout(700)
    if (SCREENSHOTS) await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

const TEST_BIBLE = {
    name: "Test Bible",
    books: ["Genesis", "Exodus"].map((name, i) => ({
        number: i + 1,
        name,
        chapters: [1, 2].map((number) => ({
            number,
            verses: [1, 2, 3, 4, 5, 6, 7, 8].map((verse) => ({ number: verse, text: `${name} ${number} verse number ${verse} text` }))
        }))
    }))
}

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${userDataFolder}`],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
}

async function getMainWindow() {
    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!
}

async function close() {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), new Promise((resolve) => setTimeout(resolve, 5_000))]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await new Promise((resolve) => setTimeout(resolve, 500))
}

test.beforeAll(async () => {
    storeFolder = tmpFolder()
    userDataFolder = tmpFolder()
    await launch()

    const dataFolder = tmpFolder()
    await setDialogPath(dataFolder)

    await getMainWindow()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    // create a show with two slides
    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Layout Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(slides()).toHaveCount(2)

    await expect.poll(() => findOutputWindow(), { timeout: 20_000 }).toBeTruthy()
    outputWindow = findOutputWindow()!
})

test.afterAll(async () => {
    await close()
    folders.forEach((a) => a.removeCallback())
})

async function setDialogPath(filePath: string) {
    await app.evaluate(async ({ dialog }, p) => {
        dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [p] })
        dialog.showOpenDialogSync = (): any => [p]
    }, filePath)
}

const findOutputWindow = () => app.windows().find((w) => w !== main && w.url().includes("index.html"))
// the whole event is in the list
const slides = () => main.locator(".flowItem.isActive .grid > .main")
const live = () => outputWindow.locator("body")
const top = (name: string) => main.locator(".top").getByText(name, { exact: true })
const drawerTabs = () => main.locator(".drawer .top .tabs")
const tools = () => main.getByTestId("side_tools")
const toolTab = (name: string) => tools().locator(`.tabs button[data-title*="${name}"]`)
const verse = (text: string) => main.locator(".biblesPage .verses").getByText(text)

test("Timers and actions are in the right column", async () => {
    // only these are left in the drawer
    await expect(drawerTabs().locator("button")).toHaveText(["Library"])

    // timers
    await toolTab("Timers").waitFor()
    await expect(tools().locator(".tabs button")).toHaveCount(6) // no "new" button here
    await tools().locator(".heading button").click()
    await main.locator(".popup").getByText("From start to end").click()
    await main.locator(".popup input").first().fill("Pre-service")
    await main.locator(".popup input").first().blur()
    await main.keyboard.press("Escape")
    await expect(main.locator(".popup")).toHaveCount(0)
    await expect(tools().locator(".list")).toContainText("Pre-service")
    await tools().locator(".timers .name button").first().click()
    await expect(tools().locator(".list")).toContainText("4:5")
    await expect(tools().locator(".list")).toContainText("+1m")
    await screenshot("show")

    // actions
    await toolTab("Actions").click()
    await tools().locator(".heading button").click()
    await expect(main.locator(".popup")).toContainText("action", { ignoreCase: true })
    await screenshot("new_action")
    // named automatically
    await main.locator(".popup").getByText("Choose action").first().click()
    await main.locator(".popup").getByText("Clear slide", { exact: true }).click()
    await main.locator(".popup .popup-close").click()
    await expect(main.locator(".popup")).toHaveCount(0)

    // a coloured tile, and the color can be changed
    const tile = tools().getByTestId("action_tiles").locator(".tile").filter({ hasText: "Clear slide" })
    const color = () => tile.locator(".box").evaluate((elem) => getComputedStyle(elem).backgroundColor)
    await expect(tile).toBeVisible()
    const before = await color()
    await tile.click({ button: "right" })
    await main.locator(".contextMenu").getByText("Change color").click()
    await screenshot("action_color")
    await main.locator(".popup .pickColor").nth(3).click()
    await expect.poll(color).not.toBe(before)
    await main.locator(".popup .popup-close").click()
    await screenshot("actions")

    // it does what it should
    await slides().first().click()
    await expect(slides().first()).toHaveClass(/active/)
    await expect(live()).toContainText("first slide text")
    await tile.click()
    await expect(live()).not.toContainText("first slide text")

    // close & open the panel
    await toolTab("Actions").click()
    await expect(tools().locator(".list")).toHaveCount(0)
    await toolTab("Timers").click()
    await expect(tools().locator(".list")).toContainText("Pre-service")
})

test("Overlays can be put on the screens from the right column", async () => {
    const overlay = tools().getByTestId("overlay_tool").locator(".overlay").filter({ hasText: "Clock" }).first()
    const shown = () => outputWindow.locator(".item").count()

    await slides().first().click()
    await expect(slides().first()).toHaveClass(/active/)
    await toolTab("Overlays").click()
    await expect.poll(shown).toBe(1) // the lyrics
    await overlay.click()
    await expect(overlay).toHaveAttribute("aria-pressed", "true")
    await expect.poll(shown).toBe(2)
    await screenshot("overlays")

    // the keyboard still changes slides
    await main.keyboard.press("Space")
    await expect(slides().nth(1)).toHaveClass(/active/)
    await expect(overlay).toHaveAttribute("aria-pressed", "true")

    await overlay.click()
    await expect(overlay).toHaveAttribute("aria-pressed", "false")
    await expect.poll(shown).toBe(1)
    await slides().first().click()

    // not while the screens are locked
    await main.keyboard.press("Control+l")
    await expect(overlay).toBeDisabled()
    await main.keyboard.press("Control+l")
    await expect(overlay).toBeEnabled()

    // they are changed in the Library
    await tools().locator(".heading button").click()
    await expect(main.locator(".drawer").getByText("New overlay")).toBeVisible()
    await screenshot("edit_overlays")
    await main.getByTestId("library_media").click()
    await toolTab("Timers").click()
})

test("Bibles is a page in the top bar", async () => {
    await top("Bibles").click()
    await expect(main.locator(".drawer")).toHaveCount(0)

    // import a Bible
    const file = path.join(tmpFolder(), "Test Bible.json")
    fs.writeFileSync(file, JSON.stringify(TEST_BIBLE))
    await setDialogPath(file)
    await main.getByText("New Bible").click()
    await main.locator(".popup").getByText(/local/i).first().click()
    await main.locator(".popup button").last().click()
    const imported = main.locator(".popup", { hasText: "Imported" })
    await imported.waitFor({ timeout: 20_000 })
    await imported.locator("button").last().click()
    await expect(main.locator(".popup")).toHaveCount(0)

    await expect(main.locator(".biblesPage")).toBeVisible()
    await expect(main.locator(".column")).not.toContainText("ollection")

    // nothing is shown before the book, chapter & verse is chosen
    const menu = (i: number) => main.getByTestId("verse_menus").locator(".dropdown-trigger").nth(i)
    const choose = async (i: number, value: string) => {
        await menu(i).click({ position: { x: 20, y: 25 } })
        await main.getByTestId("verse_menus").getByRole("option", { name: value, exact: true }).click()
    }
    const verses = main.locator(".biblesPage .verse")
    await expect(main.locator(".biblesPage")).toContainText("Choose a book, chapter and verse")
    await expect(verses).toHaveCount(0)
    await choose(0, "Exodus")
    await expect(menu(1)).toHaveText("")
    await expect(main.getByText("verse number")).toHaveCount(0)
    await choose(1, "2")
    await expect(menu(2)).toHaveText("")
    await expect(main.getByText("verse number")).toHaveCount(0)
    await screenshot("bibles_choosing")
    await choose(2, "4")
    await expect(verses).toHaveCount(1)
    await expect(verses).toContainText("Exodus 2 verse number 4 text")
    await expect(main.locator(".scroll.scripture")).toContainText("Exodus 2 verse number 4 text")
    await expect(live()).not.toContainText("Exodus")
    await verses.dblclick()
    await expect(live()).toContainText("Exodus 2 verse number 4 text")
    await screenshot("bibles_chosen")

    // several verses in a row
    await choose(3, "7")
    await expect(verses).toHaveCount(4)
    await expect(menu(2)).toHaveText("4")
    await expect(menu(3)).toHaveText("7")
    await expect(live()).toContainText("Exodus 2 verse number 7 text")
    await expect(live()).toContainText("Exodus 2:4-7")
    await screenshot("bibles_range")
    // back to one, and choosing another first verse starts over
    await choose(3, "None")
    await expect(verses).toHaveCount(1)
    await choose(3, "5")
    await expect(verses).toHaveCount(2)
    await choose(2, "4")
    await expect(menu(3)).toHaveText("")
    await expect(verses).toHaveCount(1)
    await expect(live()).not.toContainText("number 5")
    await expect(live()).toContainText("Exodus 2 verse number 4 text")

    // a new book hides the verse, but the one on the screens stays
    await choose(0, "Genesis")
    await expect(verses).toHaveCount(0)
    await main.keyboard.press("Control+Enter")
    await main.waitForTimeout(300)
    await expect(live()).toContainText("Exodus 2 verse number 4 text")

    // several verses from the search
    await main.locator(".biblesPage .search").fill("Genesis 1:2-3")
    await expect(verses).toHaveCount(2)
    await expect(menu(2)).toHaveText("2")
    await expect(menu(3)).toHaveText("3")

    // search for a reference & play it
    await main.locator(".biblesPage .search").fill("Exodus 2:3")
    await expect(verse("Exodus 2 verse number 3 text")).toBeVisible()
    await main.locator(".biblesPage .search").press("Control+Enter")
    await expect(live()).toContainText("Exodus 2 verse number 3 text")
    await screenshot("bibles")

    // next verse, here and after leaving the page
    await main.keyboard.press("Control+ArrowLeft")
    await expect(live()).toContainText("Exodus 2 verse number 2 text")
    await top("Show").click()
    await expect(slides()).toHaveCount(2)
    await main.keyboard.press("Control+ArrowRight")
    await expect(live()).toContainText("Exodus 2 verse number 3 text")

    // nothing from the closed page reacts when searching in the drawer
    await main.keyboard.press("Control+f")
    await main.locator(".drawer .search").first().fill("Layout")
    await main.keyboard.press("Control+Enter")
    await expect(live()).toContainText("first slide text")
    await expect(live()).not.toContainText("Exodus")

    // add to the event
    await top("Bibles").click()
    await main.locator(".biblesPage .search").fill("Genesis 1:2")
    await expect(verse("Genesis 1 verse number 2 text")).toBeVisible()
    await main.locator(".biblesPage .search").press("Enter")
    await top("Show").click()
    await expect(main.locator("#projectArea")).toContainText("Genesis 1")
})

test("Service mode has Bibles, but not timers and actions", async () => {
    await turnOnVolunteerMode(app, main)
    await expect(tools()).toHaveCount(0)
    await expect(drawerTabs().locator("button")).toHaveText(["Library"])

    await top("Bibles").click()
    await main.locator(".biblesPage .search").fill("Genesis 2:4")
    await main.locator(".biblesPage .search").press("Control+Enter")
    await expect(live()).toContainText("Genesis 2 verse number 4 text")
    await screenshot("service_bibles")

    await main.getByText("Service order").click()
    await expect(main.locator(".drawer")).toBeVisible()
    await turnOffVolunteerMode(app, main)
    await expect(tools()).toBeVisible()
})

test("The buttons in the top bar don't cover each other in a small window", async () => {
    const resize = (width: number) => app.evaluate(({ BrowserWindow }, width) => BrowserWindow.getAllWindows().forEach((a) => a.webContents.getURL().includes("index.html") && a.getTitle() !== "Output" && a.setContentSize(width, 860)), width)
    const [width, height] = await main.evaluate(() => [window.innerWidth, window.innerHeight])

    for (const size of [1440, 1390, 1280, 1265, 1255, 1145, 1135, 960]) {
        await resize(size)
        await expect.poll(() => main.evaluate(() => window.innerWidth)).toBe(size)
        const more = (await main.locator(".top .more").boundingBox())!
        const mediaBin = (await main.locator("#media_bin_button").boundingBox())!
        expect(more.x + more.width, `${size} wide`).toBeLessThanOrEqual(mediaBin.x)
    }

    await app.evaluate(({ BrowserWindow }, [width, height]) => BrowserWindow.getAllWindows().forEach((a) => a.webContents.getURL().includes("index.html") && a.getTitle() !== "Output" && a.setContentSize(width, height)), [width, height])
    await expect.poll(() => main.evaluate(() => window.innerWidth)).toBe(width)
})

test("Library has Media, Inputs & Overlays", async () => {
    const heading = (id: string) => main.getByTestId(`library_${id}`)
    const list = (id: string) => main.getByTestId(`library_${id}_list`)

    // the show categories and the backgrounds are both media
    await expect(main.locator(".drawer .library .header")).toHaveText(["Media", "Inputs", "Overlays"])
    await expect(heading("media")).toHaveClass(/active/)
    await expect(list("media")).toContainText("Songs")
    await expect(list("media")).toContainText("Backgrounds")
    await expect(heading("overlays")).toBeInViewport({ ratio: 1 })
    await screenshot("library_shows")

    await heading("overlays").click()
    await expect(heading("overlays")).toHaveClass(/active/)
    await expect(list("media")).toHaveCount(0)
    await expect(list("overlays").locator(".selectElem").first()).toBeInViewport({ ratio: 1 })
    await expect(main.locator(".drawer")).toContainText("Vignette")
    await screenshot("library_overlays")

    await heading("inputs").click()
    await expect(heading("inputs")).toHaveClass(/active/)
    await expect(list("inputs").locator(".selectElem")).toHaveText(["Cameras & screens", "Online"])
    await expect(main.locator(".drawer")).toContainText("Blackmagic")
    await expect(drawerTabs().locator("button.active, button.isActive")).toHaveCount(1)
    await screenshot("library_inputs")

    // back to the shows, and every heading can be closed
    await heading("media").click()
    await expect(heading("media")).toHaveClass(/active/)
    await expect(main.locator(".drawer")).toContainText("Layout Test")
    await heading("media").click()
    await expect(list("media")).toHaveCount(0)
    await expect(main.locator(".drawer")).toContainText("Layout Test")
    await heading("media").click()
    await expect(list("media")).toContainText("Songs")
})

test("The right column is as tall as the window", async () => {
    const column = (await main.locator("#rightPanel").boundingBox())!
    const drawer = (await main.locator(".drawer").boundingBox())!
    const search = (await main.locator(".drawer .top .search").last().boundingBox())!
    const height = await main.evaluate(() => window.innerHeight)
    expect(Math.round(column.y + column.height)).toBe(height)
    expect(drawer.x + drawer.width).toBeLessThanOrEqual(column.x + 1)
    expect(search.x + search.width).toBeLessThanOrEqual(column.x + 1)

    // the timers, actions & audio use the rest of the column
    const tools = (await main.getByTestId("side_tools").boundingBox())!
    expect(height - (tools.y + tools.height)).toBeLessThan(12)

    // details & options are opened from a button beside the search
    const info = main.locator(".drawer .content .info")
    await expect(info).toHaveCount(0)
    await main.locator("#drawer_info_button").click()
    await expect(info).toBeVisible()
    await main.waitForTimeout(300)
    await screenshot("drawer_info")
    await main.locator("#drawer_info_button").click()
    await expect(info).toHaveCount(0)

    // no drawing
    await expect(main.locator('.top button[data-title*="drawing" i]')).toHaveCount(0)
})

test("Audio is next to timers and actions", async () => {
    await toolTab("Audio").click()
    await expect(tools().locator(".list")).toContainText("Mixer")
    await screenshot("audio")
    await tools().locator(".selectElem").first().click()
    await expect(tools().locator(".list .top")).toBeVisible()
    await screenshot("audio_all")
    await tools().locator(".list .top button").first().click()
    await tools().getByText("Mixer").click()
    await screenshot("audio_mixer")
    await tools().locator(".list .top button").first().click()
    await expect(tools().locator(".list")).toContainText("Mixer")
})

test("Metadata opens from a button", async () => {
    await main.locator("#projectArea").getByText("Layout Test").click()
    await expect(slides()).toHaveCount(2)
    await main.locator('button[data-title*="Metadata"]').click()
    await expect(main.locator(".popup")).toContainText("Metadata")
    await screenshot("metadata")
    await main.locator(".popup .popup-close").click()
})

test("Groups are only shown when creating an arrangement", async () => {
    const groups = main.getByTestId("arrangement_groups")
    await expect(groups).toHaveCount(0)

    await main.locator('button[data-title*="arrangement" i]').first().click()
    await main.locator(".popup").getByText("Rename").last().click()
    await expect(main.locator(".popup")).toHaveCount(0)
    await expect(groups).toBeVisible()
    await groups.getByText("Chorus").first().click()
    await expect(slides()).toHaveCount(3)
    await screenshot("groups")

    await groups.getByText("Done").click()
    await expect(groups).toHaveCount(0)
    await expect(slides()).toHaveCount(3)
    await screenshot("groups_done")
})

test("Arrangements can be deleted from the list", async () => {
    const list = main.locator(".header .dropdown-trigger")
    const options = main.locator(".header .dropdown li[aria-selected]")
    const remove = (index: number) => options.nth(index).locator(".delete-button").click()

    // one more, that can be deleted
    await list.click()
    await main.locator(".header .dropdown").getByText("New arrangement").click()
    await main.locator('.header .dropdown input[type="text"]').fill("Extra")
    await main.keyboard.press("Enter")
    await expect(list).toContainText("Extra")

    await list.click()
    await expect(options).toHaveCount(3)
    await expect(options.locator(".delete-button")).toHaveCount(3)
    await screenshot("arrangement_list")

    // cancel
    const extra = (await options.allInnerTexts()).findIndex((a) => a.includes("Extra"))
    await remove(extra)
    await expect(main.locator(".popup")).toContainText("Extra")
    await screenshot("arrangement_delete")
    await main.keyboard.press("Escape")
    await expect(main.locator(".popup")).toHaveCount(0)
    await expect(list).toContainText("Extra")

    // an arrangement on the screens is kept
    // (the list stays open, and covers the first slide when the window is wide)
    if (await options.count()) await list.click()
    await expect(options).toHaveCount(0)
    await slides().first().click()
    await expect(live()).toContainText("slide text")
    if (!(await options.count())) await list.click()
    await remove(extra)
    await expect(main.getByText("This arrangement is on the screens")).toBeVisible()
    await expect(main.locator(".popup")).toHaveCount(0)
    await main.getByText("Clear all").first().click()

    await main.waitForTimeout(500)
    if (!(await options.count())) await list.click()
    await remove(extra)
    await main
        .locator(".popup button")
        .filter({ hasText: /yes|delete|confirm/i })
        .first()
        .click()
    await expect(main.locator(".popup")).toHaveCount(0)

    // back to another arrangement, with all of its slides
    await expect(list).not.toContainText("Extra")
    await expect(slides().first()).toBeVisible()
    if (!(await options.count())) await list.click()
    await expect(options).toHaveCount(2)
    await options.filter({ hasText: "Default 2" }).click()
    await expect(slides()).toHaveCount(3)
})

test("Sections have no empty text box", async () => {
    await main.locator("#leftPanel, .left").first().locator(".addButton").click()
    await main.locator('button[data-title*="section" i]').first().click()
    await main.locator("#projectArea button.section").first().click()
    await expect(main.locator("#sectionTitle")).toBeVisible()
    await expect(main.locator(".center textarea")).toHaveCount(0)
    await expect(main.getByPlaceholder("Type something")).toHaveCount(0)
    await screenshot("section")

    await main.locator("#projectArea").getByText("Layout Test").first().click()
    await expect(slides()).toHaveCount(3)
})

test("The media bin button opens and closes the bottom section", async () => {
    const button = main.locator("#media_bin_button")
    const height = async () => (await main.locator(".drawer").boundingBox())!.height
    const openHeight = await height()

    await button.click()
    await expect.poll(height).toBe(40)
    await screenshot("media_bin_closed")

    await button.click()
    await expect.poll(height).toBe(openHeight)
    await expect(main.locator(".drawer")).toContainText("Drag images, videos and audio here")
    await screenshot("media_bin_open")

    // from another page
    await top("Bibles").click()
    await button.click()
    await expect(main.locator(".drawer")).toContainText("Drag images, videos and audio here")
})

const visibleWindows = () =>
    app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
            .filter((a) => a.isVisible())
            .map((a) => a.webContents.getURL())
    )

test("The last used event is opened when the app starts", async () => {
    await main.keyboard.press("Control+s")
    await main.waitForTimeout(2_000)
    await close()

    await launch()
    await getMainWindow()

    // the loading screen is shown until the first song is open
    let loadingSince = 0
    let loadingTime = 0
    await expect
        .poll(
            async () => {
                const visible = await visibleWindows()
                if (visible.some((url) => url.includes("loading.html"))) loadingSince = loadingSince || Date.now()
                if (!visible.some((url) => url.includes("index.html"))) return false
                loadingTime = loadingSince ? Date.now() - loadingSince : 0
                return true
            },
            { timeout: 30_000, intervals: [50] }
        )
        .toBe(true)
    expect(loadingTime).toBeGreaterThan(1_000)
    expect(await slides().count()).toBe(3)
    await expect.poll(async () => (await visibleWindows()).some((url) => url.includes("loading.html"))).toBe(false)
    await expect(main.locator("#projectArea")).toContainText("Layout Test")

    // but nothing is on the screens
    await expect.poll(() => !!findOutputWindow(), { timeout: 20_000 }).toBe(true)
    outputWindow = findOutputWindow()!
    await main.waitForTimeout(1_500)
    await expect(live()).not.toContainText("slide text")
    await screenshot("last_event")
})

test("There is no start page when the last event is empty", async () => {
    await main.locator("#projectArea").waitFor()
    await main.keyboard.press("Control+s")
    await main.waitForTimeout(2_000)
    await close()

    const projectsFile = path.join(storeFolder, "projects.json")
    const data = JSON.parse(fs.readFileSync(projectsFile, "utf8"))
    for (const event of Object.values(data.projects) as { shows: unknown[] }[]) event.shows = []
    fs.writeFileSync(projectsFile, JSON.stringify(data))

    await launch()
    await getMainWindow()

    await expect(main.getByText("This event is empty")).toBeVisible({ timeout: 30_000 })
    await expect(main.getByText("Hope UC Studio", { exact: true })).toHaveCount(1) // only in the top bar
    await expect(main.getByText("Documentation")).toHaveCount(0)
    await screenshot("empty_event")
})
