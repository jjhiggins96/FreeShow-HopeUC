import { describe, expect, test } from "vitest"
import type { OutVisuals, VisualClip } from "../../../types/Visuals"
import { coverVisuals, fillMoods, getDefaultMoods, getDrift, getMoodLayers, getOutLayers, getValidSettings, placeClip, sortReadyMade } from "./visualsHelper"

const visuals: OutVisuals = { layers: [{ clipId: "a", path: "/a.mp4", type: "video", startedAt: 0 }], fade: 0 }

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
        const layers = fillMoods([...moods, { id: "x", name: "Mine", color: "", layers: [] }], [own, ...readyMade], readyMade).map((a) => getMoodLayers(a).map((layer) => layer?.clipId || ""))
        expect(layers).toEqual([
            ["id Aurora", "id Light Rays 2", ""],
            ["id Own", "", ""],
            ["", "", ""],
            ["id Teal Drift", "", ""],
            ["", "", ""],
            ["", "", ""]
        ])
    })
})

describe("layers", () => {
    const clip = (id: string, isEffect = false): VisualClip => ({ id, name: id, path: `/${id}.mp4`, type: "video", isEffect })
    const [a, b, dust, haze, bokeh] = [clip("a"), clip("b"), clip("dust", true), clip("haze", true), clip("bokeh", true)]
    const ids = (layers: any[]) => layers.map((layer) => layer?.clipId || "")

    test("effects are stacked on top, and removed when used again", () => {
        let layers = placeClip([null, null, null], a)
        layers = placeClip(layers, dust)
        layers = placeClip(layers, haze)
        expect(ids(layers)).toEqual(["a", "dust", "haze"])
        expect(layers.map((layer) => layer?.blend)).toEqual([undefined, "screen", "screen"])
        expect(ids(placeClip(layers, bokeh))).toEqual(["a", "dust", "bokeh"])
        expect(ids(placeClip(layers, dust))).toEqual(["a", "", "haze"])
    })
    test("a clip goes in the selected layer, and keeps its settings", () => {
        const layers = placeClip([{ clipId: "a" }, { clipId: "dust", blend: "normal", hue: 40, hidden: true }, null], b, 1)
        expect(layers[1]).toEqual({ clipId: "b", blend: "normal", hue: 40, hidden: false })
        expect(placeClip(layers, haze, 1)[1]?.blend).toBe("screen")
    })
    test("a change of speed continues from the same place", () => {
        const [before] = getOutLayers([{ clipId: "a" }], [a], [null], 1000)
        const [after] = getOutLayers([{ clipId: "a", speed: 2 }], [a], [before], 5000)
        // 4 seconds in
        expect(getDrift(4, 12, after!.startedAt, 5000, 2)).toBeCloseTo(0)
        expect(getDrift(6, 12, after!.startedAt, 6000, 2)).toBeCloseTo(0)
    })
    test("only known settings are accepted from other devices", () => {
        expect(getValidSettings({ opacity: 5, speed: "2", blur: NaN, blend: "url(x)", tint: "red;", path: "/etc/passwd", clipId: "x", mirror: 1, hue: 90 })).toEqual({ opacity: 1, mirror: true, hue: 90 })
    })
})
