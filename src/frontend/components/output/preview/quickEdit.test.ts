import { describe, expect, it } from "vitest"
import { linesToPlainText, updateLinesText } from "./quickEdit"

const line = (...parts: [string, string][]) => ({ align: "text-align: left;", text: parts.map(([value, style]) => ({ value, style })) })

describe("updateLinesText", () => {
    const lines = [line(["Amazing ", "a"], ["grace", "b"]), line(["how sweet", "c"]), line(["the sound", "d"])]

    it("changes nothing when the text is the same", () => {
        expect(updateLinesText(lines, linesToPlainText(lines))).toEqual(lines)
    })

    it("keeps the style of each part when fixing a typo", () => {
        expect(updateLinesText(lines, "Amazing GRACE\nhow sweet\nthe sound")[0]).toEqual(line(["Amazing ", "a"], ["GRACE", "b"]))
        expect(updateLinesText(lines, "Amazin grace\nhow sweet\nthe sound")[0]).toEqual(line(["Amazin ", "a"], ["grace", "b"]))
        expect(updateLinesText(lines, "Amazing grace!\nhow sweet\nthe sound")[0]).toEqual(line(["Amazing ", "a"], ["grace!", "b"]))
    })

    it("handles changes across differently styled parts", () => {
        expect(linesToPlainText(updateLinesText(lines, "Amaze\nhow sweet\nthe sound"))).toBe("Amaze\nhow sweet\nthe sound")
        expect(linesToPlainText(updateLinesText(lines, "X"))).toBe("X")
    })

    it("only touches the line that is added or removed", () => {
        const added = updateLinesText(lines, "Amazing grace\nNEW\nhow sweet\nthe sound")
        expect(added).toEqual([lines[0], line(["NEW", "b"]), lines[1], lines[2]])
        expect(updateLinesText(lines, "Amazing grace\nthe sound")).toEqual([lines[0], lines[2]])
    })

    it("can be emptied and filled again", () => {
        const empty = updateLinesText([lines[1]], "")
        expect(empty).toEqual([line(["", "c"])])
        expect(updateLinesText(empty, "hello")).toEqual([line(["hello", "c"])])
        expect(linesToPlainText(updateLinesText(undefined, "a\nb"))).toBe("a\nb")
    })

    it("keeps chords above the same words", () => {
        const withChords = [
            {
                ...line(["one two three", ""]),
                chords: [
                    { id: "1", pos: 0, key: "C" },
                    { id: "2", pos: 8, key: "G" }
                ]
            }
        ]
        expect(updateLinesText(withChords, "one twenty three")[0].chords?.map((a) => a.pos)).toEqual([0, 11])
    })

    it("gives the exact text back for any edit", () => {
        const texts = ["", "a", "aa\naa", "Amazing grace grace", "\n\n", "how sweet\nAmazing grace", "the sound\nthe sound\nthe sound\nhow"]
        texts.forEach((text) => expect(linesToPlainText(updateLinesText(lines, text))).toBe(text))
    })
})
