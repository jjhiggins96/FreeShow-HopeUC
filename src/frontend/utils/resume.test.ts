import { describe, expect, it } from "vitest"
import type { ResumeData } from "../../types/Main"
import { canResume, getLive } from "./resumeHelper"

const closed = (version: string): ResumeData => ({ version, closedAt: 1_000_000, project: "event", item: null, screensOn: ["a"], live: {} })
const minutes = (count: number) => 1_000_000 + count * 60_000
const screen = (out: any) => ({ out }) as any

describe("resume", () => {
    it("only resumes right after another version was closed", () => {
        expect(canResume(closed("1.0.9"), "1.0.10", minutes(1))).toBe(true)
        expect(canResume(closed("1.0.10"), "1.0.9", minutes(1))).toBe(true)
        expect(canResume(closed("1.0.10"), "1.0.10", minutes(1))).toBe(false)
        expect(canResume(closed("1.0.9"), "1.0.10", minutes(10))).toBe(false)
        expect(canResume(closed("1.0.9"), "1.0.10", minutes(-1))).toBe(false)
    })

    it("keeps what is on each screen", () => {
        const slide = { id: "song", layout: "main", index: 3, line: 1 }
        const outputs = { a: screen({ slide, overlays: ["logo"], effects: [], refresh: 4 }), b: screen({ slide: null, background: null }), c: screen(undefined) }
        expect(getLive(outputs, () => 0)).toEqual({ a: { slide, overlays: ["logo"] } })
    })

    it("continues a video, but starts a loop from the beginning", () => {
        const outputs = { a: screen({ background: { path: "talk.mp4" } }), b: screen({ background: { path: "loop.mp4", loop: true } }) }
        expect(getLive(outputs, () => 42)).toEqual({ a: { background: { path: "talk.mp4", startAt: 42 } }, b: { background: { path: "loop.mp4", loop: true } } })
    })

    it("leaves out PowerPoint", () => {
        expect(getLive({ a: screen({ slide: { id: "file.pptx", type: "ppt" } }) }, () => 0)).toEqual({})
    })
})
