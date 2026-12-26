import { describe, expect, it } from "vitest"
import { getPrompt, matchSong, parseDraft, slidesToText, textToSlides } from "./draft"

let count = 0
const createId = () => String(count++)
// stand in for the edit distance used in the app
const similarity = (a: string, b: string) => {
    const same = [...a].filter((char, i) => char === b[i]).length
    return same / Math.max(a.length, b.length)
}

describe("parseDraft", () => {
    it("reads a draft, also from a code block", () => {
        const response = '```json\n{"name":" Sunday ","items":[{"type":"song","title":"Way Maker","slides":["lyrics"]},{"type":"slides","title":"Welcome","slides":["Welcome\\n\\n10am ","  "]}]}\n```'
        const draft = parseDraft(response, createId)
        expect(draft?.name).toBe("Sunday")
        // lyrics are never kept, and a blank line inside a slide doesn't split it
        expect(draft?.items.map(({ type, title, text }) => ({ type, title, text }))).toEqual([
            { type: "song", title: "Way Maker", text: "" },
            { type: "slides", title: "Welcome", text: "Welcome\n10am" }
        ])
    })

    it("skips unknown and empty items", () => {
        expect(parseDraft('{"name":"","items":[{"type":"video","title":"a"},{"type":"section","title":" "}]}', createId)).toBeNull()
        expect(parseDraft('{"items":"no"}', createId)).toBeNull()
        expect(parseDraft('{"name":"cut off', createId)).toBeNull()
    })
})

it("splits and joins slides", () => {
    const slides = ["One\nline", "Two"]
    expect(textToSlides(slidesToText(slides))).toEqual(slides)
    expect(textToSlides("One\r\n \r\n\r\nTwo\n")).toEqual(["One", "Two"])
})

it("sends the current draft when asking for a change", () => {
    const draft = { name: "Sunday", items: [{ id: "a", type: "slides" as const, title: "Points", text: "One\n\nTwo" }] }
    const prompt = getPrompt("notes", ["Way Maker"], { draft, change: "shorter" })
    expect(prompt).toContain('"slides":["One","Two"]')
    expect(prompt).toContain("shorter")
    expect(prompt).toContain("Way Maker")
})

describe("matchSong", () => {
    const library = [
        { id: "1", name: "Holy Spirit" },
        { id: "2", name: "Way Maker (Live) - Leeland" },
        { id: "3", name: "Goodness Of God" },
        { id: "4", name: "God's Not Dead" }
    ]
    const match = (title: string) => matchSong(title, library, similarity)?.id

    it("finds the same song written differently", () => {
        expect(match("way maker")).toBe("2")
        expect(match("Goodness of God!")).toBe("3")
        expect(match("Gods Not Dead")).toBe("4")
        expect(match("Goodness of Gof")).toBe("3")
    })

    it("does not pick another song", () => {
        expect(match("Holy")).toBeUndefined()
        expect(match("Great Are You Lord")).toBeUndefined()
        expect(match("")).toBeUndefined()
    })
})
