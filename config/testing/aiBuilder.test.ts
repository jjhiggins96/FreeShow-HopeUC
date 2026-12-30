import { expect, test, type Page } from "@playwright/test"
import { _electron as electron, type ElectronApplication } from "playwright"
import tmp from "tmp"
import { turnOnVolunteerMode } from "./volunteerMode"

// Build with AI: a described service becomes a draft, and then an event. The AI service and the online Bible are faked.
// Requires a build: npm run build

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const SCREENSHOTS = process.env.AI_BUILDER_SCREENSHOTS || ""

let app: ElectronApplication
let main: Page
const folders: tmp.DirResult[] = []

function tmpFolder() {
    const folder = tmp.dirSync({ unsafeCleanup: true })
    folders.push(folder)
    return folder.name
}

async function screenshot(name: string) {
    if (!SCREENSHOTS) return
    await delay(500) // transitions
    await main.screenshot({ path: `${SCREENSHOTS}/${name}.png` })
}

const DRAFT = {
    name: "Sunday Morning",
    items: [
        { type: "section", title: "Worship", slides: [] },
        { type: "song", title: "way maker", slides: ["should never be used"] },
        { type: "song", title: "Unknown Song", slides: [] },
        { type: "section", title: "Announcements", slides: [] },
        { type: "slides", title: "Announcements", slides: ["Youth night\nFriday 7pm", "Church lunch\nNext Sunday"] },
        { type: "section", title: "Message", slides: [] },
        { type: "scripture", title: "Romans 15:13", slides: [] },
        { type: "scripture", title: "Romans 15:99", slides: [] },
        { type: "slides", title: "Hope", slides: ["Hope is a person", "Hope is a promise"] }
    ]
}

test.beforeAll(async () => {
    app = await electron.launch({
        args: [".", "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: tmpFolder() }
    })

    const dataFolder = tmpFolder()
    await app.evaluate(
        async ({ dialog }, { folder, draft }) => {
            dialog.showOpenDialog = async (): Promise<any> => ({ canceled: false, filePaths: [folder] })

            const state = { requests: [] as any[], fail: false }
            ;(globalThis as any).aiTest = state
            const reply = (status: number, data: any) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } })

            const originalFetch = globalThis.fetch
            globalThis.fetch = async (url: any, options: any) => {
                if (!String(url).startsWith("https://api.anthropic.com/")) return originalFetch(url, options)
                if (options?.headers?.["x-api-key"] !== "good-key") return reply(401, { error: { message: "invalid x-api-key" } })
                if (String(url).endsWith("/models")) return reply(200, { data: [{ id: "claude-opus-5-6", display_name: "Claude Opus 5.6" }] })

                const body = JSON.parse(options.body)
                if (body.max_tokens === 1) return reply(200, { content: [], stop_reason: "max_tokens" })

                state.requests.push(body)
                if (state.fail) return reply(400, { error: { message: "Your credit balance is too low" } })

                const isChange = body.messages[0].content.includes("<change>")
                const result = isChange ? { ...draft, items: draft.items.filter((a: any) => a.title !== "Unknown Song") } : draft
                return reply(200, {
                    content: [
                        { type: "thinking", thinking: "" },
                        { type: "text", text: JSON.stringify(result) }
                    ],
                    stop_reason: "end_turn"
                })
            }
        },
        { folder: dataFolder, draft: DRAFT }
    )

    await expect.poll(() => app.windows().some((w) => w.url().includes("index.html")), { timeout: 30_000 }).toBe(true)
    main = app.windows().find((w) => w.url().includes("index.html"))!

    // online bible with one book & chapter
    await main.route(/\/bibles\//, (route) => {
        const path = new URL(route.request().url()).pathname
        const verses = Array.from({ length: 33 }, (_, i) => i + 1)
        let data: any = []
        if (path.endsWith("/books")) data = [{ keyName: "ROM", name: "Romans", abbreviation: "Rom" }]
        else if (path.endsWith("/chapters")) data = verses.slice(0, 16).map((number) => ({ keyName: `ROM.${number}`, number }))
        else if (path.endsWith("/verses")) data = verses.map((number) => ({ keyName: `ROM.15.${number}`, number }))
        else if (path.includes("/verses/")) data = verses.map((verseNumber) => ({ verseNumber, content: `bible text of verse ${verseNumber}` }))
        return route.fulfill({ json: data, headers: { "access-control-allow-origin": "*" } })
    })

    // first time setup
    await main.locator(".popup button.start").waitFor({ timeout: 30_000 })
    await main.locator(".popup .button-trigger").first().click()
    await main.locator(".popup button.start").click()
    await main.locator("#guideButtons").getByText("Skip").click()

    // a song in the library
    await main.getByText("New event").first().click()
    await main.getByText("New show").first().click()
    await main.locator("#name").fill("Way Maker")
    await main.getByText("Quick Lyrics").click()
    await main.getByPlaceholder("[Verse]").fill("[Verse]\nlyrics from the library")
    await main.getByTestId("create.show.popup.new.show").click()
    await expect(main.locator(".grid > .main")).toHaveCount(1)
})

test.afterAll(async () => {
    const electronProcess = app?.process()
    await Promise.race([app?.close(), delay(5_000)]).catch(() => {})
    if (electronProcess && !electronProcess.killed) electronProcess.kill("SIGKILL")
    await delay(500)
    folders.forEach((a) => a.removeCallback())
})

const builder = () => main.getByTestId("ai_builder")
const items = () => main.getByTestId("ai_builder_item")
const eventItems = () => main.locator(".listSection")
const getRequests = () => app.evaluate(() => (globalThis as any).aiTest.requests)
const setFail = (fail: boolean) => app.evaluate((_, value) => ((globalThis as any).aiTest.fail = value), fail)

test("Build a service and slides with AI", async () => {
    await main.getByTestId("ai_builder_open").click()

    // connect
    const key = builder().locator('input[type="password"]')
    await screenshot("setup")
    await key.fill("bad-key")
    await builder().getByText("Connect", { exact: true }).click()
    await expect(builder()).toContainText("That key didn't work")
    await key.fill("good-key")
    await builder().getByText("Connect", { exact: true }).click()

    // the error of the AI service is shown, and the notes are kept
    const notes = builder().locator("textarea.notes")
    await notes.fill("Sunday morning. Welcome, then Way Maker and Unknown Song.\nAnnouncements: youth night Friday 7pm, church lunch next Sunday.\nMessage on hope from Romans 15:13. Hope is a person, hope is a promise.")
    await screenshot("notes")
    await setFail(true)
    await main.getByTestId("ai_builder_generate").click()
    await expect(builder()).toContainText("Your credit balance is too low")
    await setFail(false)

    // closing the popup does not lose the notes
    await main.locator(".popup .popup-close").click()
    await expect(builder()).toHaveCount(0)
    await main.getByTestId("ai_builder_open").click()
    await expect(notes).toHaveValue(/youth night/)

    // draft
    await main.getByTestId("ai_builder_generate").click()
    await expect(items()).toHaveCount(9)
    await expect(items().nth(1)).toContainText("From your library: Way Maker")
    await expect(items().nth(2)).toContainText("Not in your library")
    await expect(items().nth(4)).toContainText("2 slide(s)")
    await expect(items().nth(6)).toContainText("The text comes from your selected Bible")
    await expect(items().nth(7)).toContainText("Couldn't find this in your Bible")
    await screenshot("draft")

    const request = (await getRequests()).at(-1)
    expect(request.model).toBe("claude-opus-5-6")
    expect(request.messages[0].content).toContain("Way Maker")

    // ask for a change
    await builder().locator(".change input").fill("remove the unknown song")
    await main.keyboard.press("Enter")
    await expect(items()).toHaveCount(8)
    expect((await getRequests()).at(-1).messages[0].content).toContain("remove the unknown song")

    // edit by hand
    await items().nth(3).locator("textarea").fill("Youth night\nFriday 8pm\n\nChurch lunch\n\nOffering")
    await expect(items().nth(3)).toContainText("3 slide(s)")

    // create the event
    await main.getByTestId("ai_builder_create").click()
    await expect(builder()).toHaveCount(0, { timeout: 20_000 })
    await expect(main.locator(".header").getByText("Sunday Morning")).toBeVisible()
    for (const name of ["Worship", "Way Maker", "Announcements", "Romans 15,13", "Romans 15:99", "Hope"]) await expect(eventItems().getByText(name).first()).toBeVisible()

    // opens the song from the library
    await expect(main.locator(".flowItem.isActive .grid > .main")).toHaveCount(1)
    await expect(main.locator(".flowItem.isActive .grid")).toContainText("lyrics from the library")
    await screenshot("event")

    // the slides & the text from the bible
    await eventItems().getByText("Announcements").last().click()
    await expect(main.locator(".flowItem.isActive .grid > .main")).toHaveCount(3)
    await expect(main.locator(".flowItem.isActive .grid")).toContainText("Friday 8pm")
    await screenshot("slides")
    await eventItems().getByText("Romans 15,13").click()
    await expect(main.locator(".flowItem.isActive .grid")).toContainText("bible text of verse 13")

    // slides are added to the open event
    const count = await eventItems().locator("button").count()
    await main.getByTestId("ai_builder_open").click()
    await builder().getByText("Just slides").click()
    await notes.fill("more slides")
    await main.getByTestId("ai_builder_generate").click()
    await expect(items()).toHaveCount(9)
    await expect(builder()).toContainText("Open event: Sunday Morning")
    await main.getByTestId("ai_builder_create").click()
    await expect(builder()).toHaveCount(0, { timeout: 20_000 })
    await expect.poll(() => eventItems().locator("button").count()).toBeGreaterThan(count)
    // a new show with the same name does not replace the first one
    await expect(eventItems().getByText("Announcements 2").first()).toBeVisible()

    // hidden for volunteers
    await turnOnVolunteerMode(app, main)
    await expect(main.getByTestId("ai_builder_open")).toHaveCount(0)
})
