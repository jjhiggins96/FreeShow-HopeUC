import { describe, expect, test } from "vitest"
import type { OutVisuals } from "../../../types/Visuals"
import { coverVisuals, getDrift } from "./visualsHelper"

const visuals: OutVisuals = { clipId: "a", path: "/a.mp4", type: "video", startedAt: 0, fade: 0 }

describe("coverVisuals", () => {
    test("a new background covers the visuals", () => {
        expect(coverVisuals(visuals, null, { path: "/b.mp4" })?.covered).toBe(true)
    })
    test("setting the same background again does not", () => {
        expect(coverVisuals(visuals, { path: "/b.mp4" }, { path: "/b.mp4" })?.covered).toBe(false)
        expect(coverVisuals({ ...visuals, covered: true }, { path: "/b.mp4" }, { path: "/b.mp4" })?.covered).toBe(true)
    })
    test("they come back when the background is cleared", () => {
        expect(coverVisuals({ ...visuals, covered: true }, { path: "/b.mp4" }, null)?.covered).toBe(false)
    })
    test("nothing without visuals", () => {
        expect(coverVisuals(null, null, { path: "/b.mp4" })).toBe(null)
    })
})

describe("getDrift", () => {
    test("goes the short way around the loop", () => {
        expect(getDrift(9.9, 10, 0, 10_100)).toBeCloseTo(0.2)
        expect(getDrift(0.1, 10, 0, 9_900)).toBeCloseTo(-0.2)
        expect(getDrift(5, 10, 0, 25_000)).toBeCloseTo(0)
    })
    test("ignores an unknown length", () => {
        expect(getDrift(1, NaN, 0, 5000)).toBe(0)
    })
})
