import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"

// Text edit: a line between slides, and groups that are clicked instead of typed.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.TEXT_SCREENSHOTS || ""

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

const editor = () => main.locator("textarea.edit")
const gaps = () => main.locator(".highlight-overlay .slide-gap")
const group = (name: string) => main.getByTestId("text_groups").getByRole("button", { name, exact: true })

/** place the text cursor right after some text */
const placeCursor = (after: string) =>
    editor().evaluate((elem: HTMLTextAreaElement, after) => {
        const index = elem.value.indexOf(after) + after.length
        elem.focus()
        elem.setSelectionRange(index, index)
    }, after)

test.beforeAll(async () => {
    await launch()

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Text Test")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nfirst line\nsecond line\n\nthird line\nfourth line\n\nfifth line\nsixth line")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(3)

    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await main.locator(".editor").getByText("Text edit", { exact: true }).click()
    await expect(editor()).toBeVisible()
})

test.afterAll(async () => {
    await quit()
    folders.forEach((a) => a.removeCallback())
})

test("A line shows where each slide ends", async () => {
    await expect(gaps()).toHaveCount(2)

    // exactly in the empty line: the third of the text for "[Verse], first, second"
    const position = await gaps()
        .first()
        .evaluate((elem) => {
            const overlay = elem.parentElement!
            const lineHeight = parseFloat(getComputedStyle(overlay).lineHeight)
            const top = elem.getBoundingClientRect().top - overlay.getBoundingClientRect().top - parseFloat(getComputedStyle(overlay).paddingTop)
            return top / lineHeight
        })
    expect(position).toBeGreaterThan(3.3)
    expect(position).toBeLessThan(3.7)

    // the coloured text has to stay aligned with the text that is edited
    const heights = await editor().evaluate((elem) => [elem.scrollHeight, document.querySelector(".highlight-overlay")!.scrollHeight])
    expect(Math.abs(heights[0] - heights[1])).toBeLessThanOrEqual(2)
    await screenshot("slide-lines")
})

test("Clicking a group adds it above the section with the text cursor", async () => {
    await expect(group("Chorus")).toBeDisabled()

    await placeCursor("third")
    await group("Chorus").click()
    await expect(editor()).toHaveValue("[Verse]\nfirst line\nsecond line\n\n[Chorus]\nthird line\nfourth line\n\nfifth line\nsixth line")
    await expect(editor()).toBeFocused()

    // a second click changes it, and it can be undone like typed text
    await group("Bridge").click()
    await expect(editor()).toHaveValue(/\n\n\[Bridge\]\nthird line/)
    await main.keyboard.press("ControlOrMeta+z")
    await expect(editor()).toHaveValue(/\n\n\[Chorus\]\nthird line/)

    await placeCursor("fifth")
    await group("Tag").click()
    await screenshot("groups")

    // saved to the show when leaving the text
    await editor().blur()
    await delay(500)
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await expect(main.locator(".grid > .main")).toHaveCount(3)
    for (const name of ["Verse", "Chorus", "Tag"]) await expect(main.locator(".flowItem.isActive .grid")).toContainText(name)
    await screenshot("slides")
})

test("A group can start a new section at the end", async () => {
    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await expect(editor()).toHaveValue(/\[Tag\]\nfifth line\nsixth line$/)
    // the editor is refreshed just after it's opened
    await delay(1_000)

    await placeCursor("sixth line")
    await main.keyboard.press("Enter")
    await group("Outro").click()
    await main.keyboard.type("last line")
    await expect(editor()).toHaveValue(/sixth line\n\n\[Outro\]\nlast line$/)
    await expect(gaps()).toHaveCount(3)

    await editor().blur()
    await delay(500)
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await expect(main.locator(".grid > .main")).toHaveCount(4)
})

test("New lines below a group keep the text underneath it", async () => {
    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await expect(editor()).toHaveValue(/\[Outro\]\nlast line$/)
    await expect(gaps()).toHaveCount(3)
    // the editor is refreshed just after it's opened
    await delay(1_000)

    // split a slide in the middle, choose a group, then press Enter
    await placeCursor("first line")
    await main.keyboard.press("Enter")
    await group("Bridge").click()
    await main.keyboard.press("Enter")
    await main.keyboard.press("Enter")
    await expect(editor()).toHaveValue(/first line\n\n\[Bridge\]\n\n\nsecond line/)
    await expect(gaps()).toHaveCount(4)
    await screenshot("new-lines")

    await editor().blur()
    await expect(editor()).toHaveValue(/first line\n\n\[Bridge\]\nsecond line/)

    // only new lines
    await placeCursor("[Bridge]")
    await main.keyboard.press("Enter")
    await expect(gaps()).toHaveCount(4)
    await editor().blur()
    await expect(editor()).toHaveValue(/first line\n\n\[Bridge\]\nsecond line/)

    // a line typed below the group is added to the same slide
    await placeCursor("[Bridge]")
    await main.keyboard.press("Enter")
    await main.keyboard.type("new line")
    await editor().blur()
    await expect(editor()).toHaveValue(/first line\n\n\[Bridge\]\nnew line\nsecond line/)
    await delay(500)
    await main.locator(".top").getByText("Show", { exact: true }).click()
    await expect(main.locator(".grid > .main")).toHaveCount(5)
    await expect(main.locator(".grid > .main").nth(1)).toContainText("second line")
    await expect(main.locator(".grid > .main").nth(1)).toContainText("Bridge")
})

test("The line stays below a new line at the end of a slide", async () => {
    await main.locator(".top").getByText("Edit", { exact: true }).click()
    await expect(editor()).toHaveValue(/\[Chorus\]\nthird line\nfourth line\n\n\[Tag\]/)
    await delay(1_000)

    /** the number of the empty line that has the slide line, counted from the top of the text */
    const gapLines = () =>
        gaps().evaluateAll((elems) =>
            elems.map((elem) => {
                const range = document.createRange()
                range.setStart(elem.parentElement!, 0)
                range.setEndBefore(elem)
                return range.toString().trimStart().split("\n").length
            })
        )
    const before = await gapLines()

    await placeCursor("fourth line")
    await main.keyboard.press("Enter")
    const lineOfCursor = await editor().evaluate((elem: HTMLTextAreaElement) => elem.value.slice(0, elem.selectionStart).split("\n").length)
    // one line further down, right below the text cursor
    await expect.poll(async () => (await gapLines())[2]).toBe(before[2] + 1)
    expect((await gapLines())[2]).toBe(lineOfCursor + 1)
    await screenshot("line-below")

    await main.keyboard.type("typed line")
    await expect(gaps()).toHaveCount(4)
    await editor().blur()
    await expect(editor()).toHaveValue(/\[Chorus\]\nthird line\nfourth line\ntyped line\n\n\[Tag\]/)
})
