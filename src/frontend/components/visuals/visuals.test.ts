import { describe, expect, test } from "vitest"
import type { OutVisuals } from "../../../types/Visuals"
import { coverVisuals, fillMoods, getDefaultMoods, getDrift, sortReadyMade } from "./visualsHelper"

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

describe("ready-made clips", () => {
    const clip = (name: string) => ({ id: `id ${name}`, name, path: `C:\\bin\\${name}.mp4`, type: "video" as const })

    test("are shown in a fixed order", () => {
        expect(sortReadyMade(["/bin/New.mp4", "/bin/Triangles.mp4", "/bin/Sunrise 2.mp4", "/bin/Aurora.mp4"])).toEqual(["/bin/Aurora.mp4", "/bin/Sunrise 2.mp4", "/bin/Triangles.mp4", "/bin/New.mp4"])
    })
    test("are added to empty moods only", () => {
        const own = clip("Own")
        const readyMade = [clip("Aurora"), clip("Light Rays 2"), clip("Party Shapes"), clip("Teal Drift")]
        const moods = getDefaultMoods().map((a) => (a.id === "upbeat" ? { ...a, layers: [own.id] } : a))
        const layers = fillMoods([...moods, { id: "x", name: "Mine", color: "", layers: [] }], [own, ...readyMade], readyMade).map((a) => a.layers)
        expect(layers).toEqual([["id Aurora", "id Light Rays 2"], ["id Own"], [], ["id Teal Drift"], [], []])
    })
})
