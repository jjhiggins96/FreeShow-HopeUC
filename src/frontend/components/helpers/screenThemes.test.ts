import { describe, expect, it } from "vitest"
import { findOrMakeTheme, getBaseTheme, getMadeFrom } from "./screenThemes"

const styles = (): any => ({ main: { name: "Main", background: "#111", template: "old", lines: 2 } })
const bold: any = { name: "Bold", category: null, items: [] }
const verse: any = { name: "Verse", category: "scripture", items: [] }
const none = { name: "Default" }

describe("slide themes on a screen", () => {
    it("keeps the other settings of the screen", () => {
        const { style } = findOrMakeTheme(styles(), "bold", bold, "main", none)
        expect(style).toMatchObject({ name: "Bold", background: "#111", lines: 2, template: "bold" })
        // Bible themes only change the verses
        expect(findOrMakeTheme(styles(), "verse", verse, "main", none).style).toMatchObject({ template: "old", templateScripture: "verse" })
        // also in a folder inside "Scripture"
        expect(findOrMakeTheme(styles(), "verse", { ...verse, category: "sub" }, "main", none, { scripture: { name: "" }, sub: { name: "", parent: "scripture" } }).style).toMatchObject({ template: "old", templateScripture: "verse" })
        // a screen without a theme
        expect(findOrMakeTheme({}, "bold", bold, "", none).style).toMatchObject({ template: "bold", madeFrom: { base: "" } })
    })

    it("uses the same one again, and goes back to the first", () => {
        const list = styles()
        list.made = findOrMakeTheme(list, "bold", bold, "main", none).style
        expect(findOrMakeTheme(list, "bold", bold, "main", none)).toEqual({ id: "made", style: null })
        expect(getMadeFrom(list.made)).toBe("bold")
        expect(getBaseTheme(list, "made")).toBe("main")
        // choosing another one does not add it to the first
        expect(findOrMakeTheme(list, "other", { ...bold, name: "Other" }, "made", none).style!.madeFrom!.base).toBe("main")

        // changed by hand: now it's a normal screen theme
        list.made.template = "other"
        expect(getMadeFrom(list.made)).toBe("")
        expect(getBaseTheme(list, "made")).toBe("made")

        delete list.main
        list.made.template = "bold"
        expect(getBaseTheme(list, "made")).toBe("")
    })
})
