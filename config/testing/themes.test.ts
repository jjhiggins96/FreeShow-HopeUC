import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Themes: the menu & page in the top bar, and choosing a theme for each screen in Looks.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.THEMES_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders = [tmp.dirSync({ unsafeCleanup: true }), tmp.dirSync({ unsafeCleanup: true })]
const [storeFolder, dataFolder] = folders.map((a) => a.name)

async function launch() {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: storeFolder }
    })
    await app.evaluate(async ({ dialog }, folder) => {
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
const openSettings = () => main.locator(".top button[data-title*=Settings i]").click()
const settingsWindow = () => main.getByTestId("settings_window")
async function openLooks() {
    await openSettings()
    await settingsPage("Screens").click()
    await settingsWindow().getByText("Edit looks").click()
}
const closeSettings = () => settingsWindow().locator(".window-close").click()

/** the actual output windows, not the previews in the main window */
const screens = () => app.windows().filter((w) => w !== main && w.url().includes("index.html"))
const outputHTML = async () => (await Promise.all(screens().map((w) => w.locator("body").innerHTML()))).join("")

const menu = () => main.getByTestId("themes_menu")
const allThemes = () => menu().getByTestId("all_themes").locator(".theme")
const themeInMenu = (name: string) =>
    allThemes()
        .filter({ has: main.getByText(name, { exact: true }) })
        .first()
const slides = () => main.locator(".grid > .main")

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Themes Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst slide text\n\n[Chorus]\nsecond slide text")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(2)
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("The Themes button opens a menu, and a click uses the theme", async () => {
    // not in the bottom section anymore
    await expect(main.locator(".drawer .top .tabs button")).toHaveText(["Library"])

    await topTab("Themes").click()
    await expect(menu()).toContainText("Click a theme to use it on the open song")
    await expect(menu().getByTestId("recent_themes")).toHaveCount(0)
    await expect.poll(() => allThemes().count()).toBeGreaterThan(5)
    await screenshot("menu")

    await themeInMenu("Header").locator(".card").click()
    await expect(menu()).toHaveCount(0)

    await topTab("Themes").click()
    await expect(menu().getByTestId("recent_themes")).toContainText("Header")
    await expect(themeInMenu("Header").locator(".main.active")).toHaveCount(1)
    await themeInMenu("Default").locator(".card").click()
    await topTab("Themes").click()
    await expect(menu().getByTestId("recent_themes").locator(".theme")).toHaveText([/Default/, /Header/])
    await screenshot("menu-recent")

    // Escape only closes the menu
    await main.keyboard.press("Escape")
    await expect(menu()).toHaveCount(0)
    await expect(slides()).toHaveCount(2)
})

test("Themes can be used on selected slides only", async () => {
    await slides()
        .first()
        .click({ modifiers: ["Control"] })
    await topTab("Themes").click()
    await expect(menu()).toContainText("on the selected slides")
    await themeInMenu("Header").locator(".card").click()
    await expect(menu()).toHaveCount(0)

    // the song still has the other theme
    await topTab("Themes").click()
    await expect(menu()).toContainText("on the open song")
    await expect(themeInMenu("Default").locator(".main.active")).toHaveCount(1)
    await main.keyboard.press("Escape")
})

test("Themes can be made, edited, renamed and deleted", async () => {
    await topTab("Themes").click()
    await menu().locator(".header button").click()
    await expect(menu()).toHaveCount(0)
    await expect(main.locator(".editArea")).toBeVisible()
    await screenshot("editor")

    // the name & delete buttons in the editor
    const header = main.getByTestId("theme_slides").locator(".header")
    await header.locator("button[data-title*='Rename this theme']").click()
    await header.locator("input").fill("Easter")
    await main.keyboard.press("Enter")
    await expect(header.locator("option:checked")).toHaveText("Easter")
    await screenshot("theme-editor-header")
    await header.locator("button[data-title*='Delete this theme']").click()
    await expect(main.locator(".popup")).toContainText("Easter")
    await main.locator(".popup").getByText("Yes", { exact: true }).click()
    await expect(header.locator("option", { hasText: "Easter" })).toHaveCount(0)
    await expect(header.locator("select")).not.toHaveValue("")
    await expect(main.locator(".editArea")).toBeVisible()

    await topTab("Themes").click()
    await menu().locator(".header button").click()
    await topTab("Themes").click()
    await expect(themeInMenu("New theme 1")).toBeVisible()
    await themeInMenu("New theme 1").locator(".card").click({ button: "right" })
    await main.locator(".contextMenu").getByText("Rename", { exact: true }).click()
    await menu().locator("input").fill("Christmas")
    await main.keyboard.press("Enter")
    await expect(themeInMenu("Christmas")).toBeVisible()

    await themeInMenu("Christmas").hover()
    await themeInMenu("Christmas").locator(".editButton").click()
    await expect(menu()).toHaveCount(0)
    await expect(main.locator(".editArea")).toBeVisible()

    await topTab("Themes").click()
    await themeInMenu("Christmas").locator(".card").click({ button: "right" })
    await main.locator(".contextMenu").getByText("Delete", { exact: true }).click()
    await expect(themeInMenu("Christmas")).toHaveCount(0)
    await main.keyboard.press("Escape")
    await topTab("Show").click()
})

test("The Themes page has screen themes and slide themes", async () => {
    await topTab("Themes").click()
    await menu().getByText("Manage all themes").click()
    const page = main.getByTestId("themes_page")
    await expect(page).toContainText("Screen themes")
    await expect(page).toContainText("Slide themes")
    await expect(page.locator("[class*='#template_card']").first()).toBeVisible()
    await screenshot("page")

    // new screen theme
    const list = main.getByTestId("screen_themes_list")
    await list.getByText("New screen theme").click()
    await main.locator(".popup button", { hasText: "Normal" }).click()
    const editor = main.getByTestId("screen_theme")
    await expect(editor.locator("h2")).toContainText("Screen theme")
    await expect(editor).toContainText("Slide theme for songs and slides")
    await main.keyboard.press("Escape")
    await screenshot("screen-theme")

    await editor.getByText("Put on Primary").click()
    await expect(editor.getByText("Put on Primary")).toHaveCount(0)
    await expect(list.locator("button.active")).toContainText("Primary")

    // a category of slide themes
    await main
        .getByTestId("slide_themes_list")
        .getByText("Bibles", { exact: true })
        .or(main.getByTestId("slide_themes_list").getByText("Scripture", { exact: true }))
        .first()
        .click()
    await expect(editor).toHaveCount(0)
    await expect(page).toContainText("Slide themes")
    await expect(page.getByTestId("screen_themes")).toHaveCount(0)
})

test("Themes are sorted in folders inside folders", async () => {
    const list = main.getByTestId("slide_themes_list")
    const page = main.getByTestId("themes_page")
    const folder = (name: string) => list.locator(".selectElem").filter({ has: main.getByText(name, { exact: true }) })
    const newInside = async (parent: string, name: string) => {
        await folder(parent).click({ button: "right" })
        await main.locator(".contextMenu").getByText("New folder inside").click()
        await list.locator("input").fill(name)
        await main.keyboard.press("Enter")
        await expect(folder(name)).toBeVisible()
    }

    await newInside("Songs", "Christmas")
    await expect(page).toContainText("Songs › Christmas")
    await newInside("Christmas", "Carols")
    await expect(page).toContainText("Songs › Christmas › Carols")

    // a theme is moved by dragging it to a folder, and is also shown in the folders around it
    await folder("Songs").click()
    const card = page.locator(".selectElem").filter({ has: main.getByText("Big Bold", { exact: true }) })
    await card.dragTo(folder("Carols"))
    const songs = await folder("Songs").locator(".count").innerText()
    await expect(folder("Carols").locator(".count")).toHaveText("1")
    await expect(folder("Christmas").locator(".count")).toHaveText("1")
    await expect(card).toHaveCount(1)
    await folder("Christmas").click()
    await expect(page.locator("[class*='#template_card']")).toHaveCount(1)
    await screenshot("folders")

    // closing a folder hides the ones inside
    await folder("Carols").click()
    await folder("Songs").locator(".toggle").click()
    await expect(folder("Christmas")).toHaveCount(0)
    await expect(page).toContainText("Slide themes: Songs")
    await folder("Songs").locator(".toggle").click()
    await expect(folder("Carols")).toBeVisible()

    // the menu in the top bar
    await topTab("Themes").click()
    const folders = menu().getByTestId("theme_folders")
    await screenshot("menu-folders")
    await folders.getByText("Songs", { exact: true }).click()
    await expect(allThemes()).toHaveCount(Number(songs))
    await folders.getByText("Christmas", { exact: true }).click()
    await folders.getByText("Carols", { exact: true }).click()
    await expect(allThemes()).toHaveCount(1)
    await expect(themeInMenu("Big Bold")).toBeVisible()
    await screenshot("menu-folder")
    await folders.getByText("All", { exact: true }).click()
    await main.keyboard.press("Escape")

    // a folder can be dragged out, and not into itself
    await folder("Christmas").dragTo(folder("Carols"))
    await folder("Christmas").click()
    await expect(page).toContainText("Songs › Christmas")
    await folder("Christmas").dragTo(folder("All"))
    await folder("Carols").click()
    await expect(page).toContainText("Slide themes: Christmas › Carols")
    await folder("Christmas").dragTo(folder("Songs"))
    await folder("Carols").click()
    await expect(page).toContainText("Songs › Christmas › Carols")

    // the folders inside a deleted folder are kept
    await folder("Christmas").click({ button: "right" })
    await main.locator(".contextMenu").getByText("Delete", { exact: true }).click()
    await expect(folder("Christmas")).toHaveCount(0)
    await folder("Carols").click()
    await expect(page).toContainText("Slide themes: Carols")
    await expect(page.locator("[class*='#template_card']")).toHaveCount(1)
})

test("A screen gets its own theme in Looks", async () => {
    await openLooks()
    const box = settingsWindow().locator(".themeBox").first()
    const popup = main.locator(".popup")
    await screenshot("looks")

    // the default look: the screen's own theme
    await box.locator("button.theme").click()
    await expect(popup).toContainText("Primary")
    await screenshot("looks-choose")
    await popup.getByTestId("choose_slide_theme").locator(".theme", { hasText: "Big" }).first().locator(".card").click()
    await expect(popup).toHaveCount(0)
    await expect(box).toContainText("Big")
    await screenshot("looks-chosen")

    // it changes what is on the screen, but not the song
    await closeSettings()
    await topTab("Show").click()
    await slides().last().click()
    await expect.poll(outputHTML).toContain("second slide text")
    const themed = await outputHTML()

    // removed: back to the theme it had
    await openLooks()
    await box.locator("button.theme").click()
    await popup.getByText("Remove theme").click()
    await expect(box).toContainText("Screen theme")
    await delay(1_500)
    const own = await outputHTML()
    const fontSizes = (html: string) => [...new Set(html.match(/font-size: ?[\d.]+px/g))].join()
    expect(fontSizes(themed)).not.toBe(fontSizes(own))

    // a look can have another theme than the screen
    await settingsWindow().getByRole("button", { name: "New look" }).click()
    await expect(box).toContainText("Screen's own")
    await box.locator("button.theme").click()
    await popup.getByTestId("choose_slide_theme").locator(".theme", { hasText: "Big" }).first().locator(".card").click()
    await expect(box).toContainText("Big")
    await delay(1_000)
    expect(fontSizes(await outputHTML())).toBe(fontSizes(own))
    await main.getByRole("button", { name: "Put on screens" }).click()
    await expect.poll(async () => fontSizes(await outputHTML())).toBe(fontSizes(themed))

    // edit
    await box.locator("button[data-title*='Edit theme']").click()
    await expect(settingsWindow()).toHaveCount(0)
    await expect(main.locator(".editArea")).toBeVisible()

    // deleting the look goes back to the screen's own
    await openLooks()
    await settingsWindow().locator(".header button[data-title*='Delete']").click()
    await popup.getByText("Yes", { exact: true }).click()
    await expect.poll(async () => fontSizes(await outputHTML())).toBe(fontSizes(own))

    // the menu opens over the window
    await topTab("Themes").click()
    await screenshot("menu-over-settings")
    await themeInMenu("Big").locator(".card").click()
    await expect(menu()).toHaveCount(0)
    await expect(settingsWindow()).toBeVisible()
    await closeSettings()
})

test("A theme has several slides, made in the theme editor", async () => {
    const editor = main.getByTestId("theme_slides")
    const slide = (name: string) => editor.locator(".slideItem").filter({ has: main.getByText(name, { exact: true }) })
    const names = () => editor.locator(".slideItem .name p")
    const addSlide = async (name: string) => {
        await editor.locator(".addSlide button").first().click()
        await main.getByTestId("add_theme_slide").getByText(name, { exact: true }).click()
    }
    const rightClick = async (name: string, action: string) => {
        await expect(main.locator(".contextMenu")).toHaveCount(0)
        await slide(name).locator(".card").click({ button: "right" })
        await main.locator(".contextMenu").getByText(action, { exact: true }).click()
    }

    // the last theme is opened again, or the one the song has
    await topTab("More").click()
    await expect(main.getByTestId("more_menu").locator("button")).toHaveText([/Stage editor/, /Theme editor/, /Overlay editor/])
    await screenshot("more")
    await main.getByTestId("more_menu").getByText("Theme editor").click()
    await expect(editor.locator("select")).not.toHaveValue("")
    await editor.locator("select").selectOption({ label: "Header" })
    await expect(editor.locator(".slideItem")).toHaveCount(1)
    await expect(main.getByTestId("rulers")).toContainText("200")

    await addSlide("Title & subtitle")
    await addSlide("Quote")
    await addSlide("Main point")
    await addSlide("Scripture")
    await expect(names()).toHaveText(["Slide 1", "Title & subtitle", "Quote", "Main point", "Scripture"])
    await expect(slide("Scripture")).toHaveAttribute("aria-current", "true")
    await screenshot("theme-editor")
    await editor.locator(".addSlide button").first().click()
    await screenshot("theme-editor-add")
    await main.keyboard.press("Escape")
    await expect(main.getByTestId("add_theme_slide")).toHaveCount(0)

    // arrow keys
    await main.keyboard.press("ArrowUp")
    await expect(slide("Main point")).toHaveAttribute("aria-current", "true")
    await screenshot("theme-editor-point")

    await rightClick("Quote", "Move up")
    await expect(names()).toHaveText(["Slide 1", "Quote", "Title & subtitle", "Main point", "Scripture"])
    await rightClick("Quote", "Duplicate")
    await expect(editor.locator(".slideItem")).toHaveCount(6)
    await rightClick("Slide 6", "Rename")
    await editor.locator("input").fill("Long quote")
    await main.keyboard.press("Enter")
    await expect(names().last()).toHaveText("Long quote")
    await rightClick("Long quote", "Delete")
    await main.locator(".popup").getByText("Yes", { exact: true }).click()
    await expect(names()).toHaveText(["Slide 1", "Quote", "Title & subtitle", "Main point", "Scripture"])

    // it's still one theme in the menu, and a slide of it can be used
    await topTab("Edit").click()
    await expect(editor).toHaveCount(0)
    await topTab("Show").click()
    await topTab("Themes").click()
    await expect(allThemes().filter({ hasText: "Main point" })).toHaveCount(0)
    await themeInMenu("Header").locator(".slideCount").click()
    const themeSlides = menu().getByTestId("theme_menu_slides").locator(".theme")
    await expect(themeSlides).toHaveCount(5)
    await themeSlides.filter({ hasText: "Quote" }).hover()
    await screenshot("menu-slides")

    // edit one of the slides
    await themeSlides.filter({ hasText: "Quote" }).locator(".editButton").click()
    await expect(menu()).toHaveCount(0)
    await expect(slide("Quote")).toHaveAttribute("aria-current", "true")
    await topTab("Show").click()
    await topTab("Themes").click()

    // recently used themes have the button as well
    const recent = menu().getByTestId("recent_themes").locator(".theme").first()
    await expect(recent.locator(".editButton")).toHaveCSS("opacity", "0")
    await recent.hover()
    await expect(recent.locator(".editButton")).toHaveCSS("opacity", "1")
    await screenshot("menu-edit-button")
    await recent.locator(".editButton").click()
    await expect(menu()).toHaveCount(0)
    await expect(editor.locator("option:checked")).toHaveText("Big")
    await topTab("Show").click()
    await topTab("Themes").click()
    await themeInMenu("Header").locator(".slideCount").click()
    await themeSlides.filter({ hasText: "Main point" }).locator(".card").click()
    await expect(menu()).toHaveCount(0)
    await screenshot("song-main-point")
    await topTab("Themes").click()
    await expect(themeInMenu("Header").locator(".main.active")).toHaveCount(1)

    // a copy has all slides, and they are deleted with the theme
    await themeInMenu("Header").locator(".card").click({ button: "right" })
    await main.locator(".contextMenu").getByText("Duplicate", { exact: true }).click()
    await main.keyboard.press("Enter")
    await expect(themeInMenu("Header (2)").locator(".slideCount")).toContainText("5")
    const count = await allThemes().count()
    await themeInMenu("Header (2)").locator(".card").click({ button: "right" })
    await main.locator(".contextMenu").getByText("Delete", { exact: true }).click()
    await expect(allThemes()).toHaveCount(count - 1)
    await themeInMenu("Default").locator(".card").click()
})

test("Volunteers can't change themes", async () => {
    await topTab("Show").click()
    await main.locator('.top button[data-title*="volunteers"]').click()
    await expect(main.getByText("Exit service mode")).toBeVisible()
    await expect(topTab("Themes")).toHaveCount(0)
    await main.keyboard.press("6")
    await expect(menu()).toHaveCount(0)
})
