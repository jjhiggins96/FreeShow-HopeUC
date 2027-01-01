import { describe, expect, it, vi } from "vitest"
import { createLyrics, isBright, isSong } from "./scrollingLyrics"

vi.mock("../../helpers/shows", () => ({ _show: () => null }))

const textbox = (lines: string[], style = "") => ({ style: "", lines: lines.map((value) => ({ align: "", text: [{ value, style }] })) })
const show: any = {
    category: "song",
    meta: {},
    slides: {
        verse: { items: [textbox(["line one", "line[_VB]two"])] },
        chorus: { items: [textbox(["the chorus"]), textbox(["{time}"])] },
        blank: { items: [] }
    }
}
const layout = (...ids: string[]) => ids.map((id) => ({ id, data: {} })) as any[]
const out = (index: number) => ({ id: "song", layout: "default", index })

describe("scrolling lyrics", () => {
    it("has the whole song in order, with repeats, and without empty slides", () => {
        const view = createLyrics(show, out(0), layout("verse", "chorus", "blank", "chorus"), [])!.view
        expect(view.slides.map((a) => a.index)).toEqual([0, 1, 3])
        expect(view.slides[0].lines.map((a) => a.text)).toEqual(["line one", "line two"])
        expect(view.slides[1].lines.map((a) => a.text)).toEqual(["the chorus"])
    })

    it("leaves out disabled slides", () => {
        const ref = layout("verse", "chorus")
        ref[1].data.disabled = true
        expect(createLyrics(show, out(0), ref, [])!.view.slides.map((a) => a.index)).toEqual([0])
    })

    it("is not used when the live slide has no words", () => {
        expect(createLyrics(show, out(1), layout("verse", "blank"), [])).toBe(null)
        expect(createLyrics(show, out(9), layout("verse"), [])).toBe(null)
    })

    it("takes the font and color from the theme, and keeps the rest of the slide", () => {
        const themed = [textbox(["the chorus"], "font-size: 90px;color: #ffee00;font-family: Arial;"), textbox(["{time}"]), { type: "media", style: "" }] as any[]
        const { view, rest } = createLyrics(show, out(1), layout("verse", "chorus"), themed)!
        expect(view.look).toEqual({ color: "#ffee00", font: "Arial" })
        expect(rest).toEqual(themed.slice(1))
    })

    it("makes the live slide bright, or just the live lines", () => {
        const bright = (range?: any) => {
            const { view } = createLyrics(show, out(0), layout("verse", "verse"), [], range)!
            return view.slides.map((slide) => slide.lines.map((line) => isBright(view, slide, line)))
        }
        expect(bright()).toEqual([[true, true], [false, false]]) // prettier-ignore
        expect(bright({ start: 1, end: 2 })).toEqual([[false, true], [false, false]]) // prettier-ignore
        expect(bright({ start: 4, end: 6 })).toEqual([[false, true], [false, false]]) // prettier-ignore
    })

    it("is only for songs", () => {
        const categories: any = { youth: { name: "Youth", icon: "song" }, sermon: { name: "Sermon", icon: "presentation" } }
        expect(isSong(show, categories)).toBe(true)
        expect(isSong({ ...show, category: null }, categories)).toBe(true)
        expect(isSong({ ...show, category: "youth" }, categories)).toBe(true)
        expect(isSong({ ...show, category: "sermon" }, categories)).toBe(false)
        expect(isSong({ ...show, category: "sermon", meta: { CCLI: "123" } }, categories)).toBe(true)
        expect(isSong({ ...show, reference: { type: "scripture" } }, categories)).toBe(false)
    })
})
