import { describe, expect, it } from "vitest"
import { getGroupReplacement, removeExtraLines, markSlideGaps } from "./textSections"

/** "|" is the text cursor */
function addGroup(textWithCaret: string, name = "Chorus") {
    const caret = textWithCaret.indexOf("|")
    const text = textWithCaret.replace("|", "")
    const r = getGroupReplacement(text, caret, name)
    const result = text.slice(0, r.start) + r.insert + text.slice(r.end)
    return result.slice(0, r.caret) + "|" + result.slice(r.caret)
}

describe("markSlideGaps", () => {
    it("marks each place where a new slide starts, and nothing else", () => {
        expect(markSlideGaps("[Verse]\na\nb\n\nc\n\n[Chorus]\nd", "#")).toBe("[Verse]\na\nb\n#\nc\n#\n[Chorus]\nd")
        expect(markSlideGaps("a\nb", "#")).toBe("a\nb")
        expect(markSlideGaps("a\n\n\n\nb", "#")).toBe("a\n#\n\n#\nb")
    })

    it("stays below a new line at the end of a slide", () => {
        expect(markSlideGaps("a\n\n\nb", "#", 2)).toBe("a\n\n#\nb")
        expect(markSlideGaps("a\n\n\nb", "#")).toBe("a\n\n#\nb")
        // text on the second line would belong to the slide below
        expect(markSlideGaps("a\n\n\nb", "#", 3)).toBe("a\n#\n\nb")
        expect(removeExtraLines("a\n\n\nb")).toBe("a\n\nb")
    })
})

describe("empty lines below a group", () => {
    it("are not a new slide", () => {
        expect(markSlideGaps("a\n\n[Chorus 1]\n\n\nb\n\nc", "#")).toBe("a\n#\n[Chorus 1]\n\n\nb\n#\nc")
        expect(removeExtraLines("a\n\n[Chorus 1]\n\n\nb\n\nc")).toBe("a\n\n[Chorus 1]\nb\n\nc")
        expect(removeExtraLines("[Verse]\n\na")).toBe("[Verse]\na")
        expect(removeExtraLines("a\n\n\n[Chorus]\nb")).toBe("a\n\n[Chorus]\nb")
    })

    it("keep empty groups, empty slides, chords and textboxes", () => {
        for (const text of ["[Break]\n\n[Chorus]\na", "[Verse]\n \n\na", "[Verse]\na\n[G]\n\nb", "[#1]\n\na", "a\n\n\n\nb"]) expect(removeExtraLines(text)).toBe(text)
        expect(markSlideGaps("[Break]\n\n[Chorus]\na", "#")).toBe("[Break]\n#\n[Chorus]\na")
    })

    it("belong to the group when it is changed", () => {
        expect(addGroup("[Verse]\n|\na")).toBe("[Chorus]\n|\na")
    })
})

describe("getGroupReplacement", () => {
    it("adds the group above the section with the cursor", () => {
        expect(addGroup("a|\nb")).toBe("[Chorus]\na|\nb")
        expect(addGroup("[Verse]\na\n\nb\nc|\n\nd")).toBe("[Verse]\na\n\n[Chorus]\nb\nc|\n\nd")
        expect(addGroup("a\n\n|b")).toBe("a\n\n[Chorus]\n|b")
    })

    it("uses the section below when the cursor is on the line between", () => {
        expect(addGroup("a\n|\nb")).toBe("a\n\n[Chorus]\n|b")
        expect(addGroup("a\n\n|\nb")).toBe("a\n\n\n[Chorus]\n|b")
    })

    it("changes the group of a section that has one", () => {
        expect(addGroup("[Verse]\na|\n\nb")).toBe("[Chorus]\na|\n\nb")
        expect(addGroup("[Ve|rse]\na")).toBe("[Chorus]|\na")
    })

    it("starts a new section on a new line at the end of a slide", () => {
        expect(addGroup("a\n|\n\nb")).toBe("a\n\n[Chorus]\n|\n\nb")
    })

    it("starts a new section at the end", () => {
        expect(addGroup("|")).toBe("[Chorus]\n|")
        expect(addGroup("a\n|")).toBe("a\n\n[Chorus]\n|")
        expect(addGroup("[Break]\n\n|")).toBe("[Break]\n\n[Chorus]\n|")
        expect(addGroup("a\n\n|")).toBe("a\n\n[Chorus]\n|")
    })

    it("does not replace textbox markers", () => {
        expect(addGroup("[#1]\na|")).toBe("[Chorus]\n[#1]\na|")
    })
})
