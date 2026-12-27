import { describe, expect, it } from "vitest"
import { getFullThemeName, getNewSlide, getScriptureSlide, getThemeSlides, getThemesList, moveSlide, packTheme, SLIDE_LAYOUTS, unpackTheme } from "./themeSlides"

const templates = (): any => ({
    black: { name: "Black", items: [{ lines: [{ text: [{ value: "A", style: "font-size: 100px;color: red;font-family: Arial;" }] }] }], settings: { backgroundColor: "#000", maxLinesPerSlide: 2 } },
    quote: { name: "Quote", items: [], theme: { id: "black", order: 2 } },
    title: { name: "Title", items: [], theme: { id: "black", order: 1 } },
    verse: { name: "Scripture", items: [], theme: { id: "black", order: 3 }, settings: { mode: "scripture" } },
    lost: { name: "Lost", items: [], theme: { id: "deleted", order: 1 } }
})

describe("theme slides", () => {
    it("lists the slides in their theme", () => {
        expect(getThemesList(templates()).map((a) => a.id)).toEqual(["black", "lost"])
        expect(getThemeSlides(templates(), "black").map((a) => a.id)).toEqual(["black", "title", "quote", "verse"])
        expect(getFullThemeName(templates(), "quote")).toBe("Black: Quote")
        expect(getFullThemeName(templates(), "black")).toBe("Black")
        expect(getScriptureSlide(templates(), "black")).toBe("verse")
    })

    it("moves a slide", () => {
        expect(moveSlide(templates(), "quote", -1)).toEqual({ quote: 1, title: 2 })
        expect(moveSlide(templates(), "title", -1)).toEqual({})
        expect(moveSlide(templates(), "black", 1)).toEqual({})
    })

    it("copies all slides of a theme", () => {
        let number = 0
        const copy = unpackTheme(packTheme(templates(), "black"), "new", () => "slide" + ++number)
        expect(copy.map((a) => [a.id, a.template.name, a.template.theme])).toEqual([
            ["new", "Black", undefined],
            ["slide1", "Title", { id: "new", order: 1 }],
            ["slide2", "Quote", { id: "new", order: 2 }],
            ["slide3", "Scripture", { id: "new", order: 3 }]
        ])
        expect((copy[0].template as any).themeSlides).toBeUndefined()
        expect(packTheme(templates(), "quote").theme).toBeUndefined()
    })

    it("makes new slides with the look of the theme", () => {
        SLIDE_LAYOUTS.forEach((layout) => {
            const { items, settings } = getNewSlide(templates().black, layout, (id) => id)
            const style = items[0].lines![0].text[0].style
            expect(style).toContain("color: red;font-family: Arial;")
            expect(style.match(/font-size/g)).toHaveLength(1)
            expect(settings).toEqual({ backgroundColor: "#000", ...(layout === "scripture" ? { mode: "scripture" } : {}) })
        })
    })
})
