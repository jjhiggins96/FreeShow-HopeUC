import { describe, expect, test } from "vitest"
import type { OutVisuals, VisualClip } from "../../../types/Visuals"
import { addReadyMadeColumns, emptyCells, getCell, getColumnClip, getColumns, getColumnTargets, getLayers, getOutLayers, getValidClipSettings, getValidLayerSettings, moveCell, moveItem, placeClips, setCell } from "./visualsGrid"
import { coverVisuals, getDrift, isDark, pressBlack, showMaster, SLIDES_CLIP, withoutSlides, sortReadyMade } from "./visualsHelper"

const visuals: OutVisuals = { layers: [], fade: 0 }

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

const clip = (id: string): VisualClip => ({ id, name: id, path: `C:\\bin\\${id}.mp4`, type: "video" })
const layers = getLayers({})
const [layer1, layer2] = layers.map((a) => a.id)
const cellsOf = (columns: any[], count: number) => columns.slice(0, count).map((column) => layers.slice(0, 2).map((layer) => column.cells?.[layer.id]?.clipId || ""))

describe("ready-made clips", () => {
    test("are shown in a fixed order", () => {
        expect(sortReadyMade(["/bin/New.mp4", "/bin/Triangles.mp4", "/bin/Sunrise 2.mp4", "/bin/Aurora.mp4"])).toEqual(["/bin/Aurora.mp4", "/bin/Sunrise 2.mp4", "/bin/Triangles.mp4", "/bin/New.mp4"])
    })
    test("only go in empty columns, and only once", () => {
        const readyMade = ["Aurora", "Light Rays 2", "Party Shapes", "Teal Drift", "Sunrise", "Mono Dots"].map(clip)
        let columns = setCell(getColumns({}), { layerId: layer1, columnId: "upbeat" }, { clipId: "Own" })
        columns = addReadyMadeColumns(columns, layers, readyMade)
        expect(cellsOf(columns, 8)).toEqual([
            ["Aurora", "Light Rays 2"],
            ["Own", ""],
            ["", ""],
            ["Teal Drift", ""],
            ["", ""],
            // the mood was used
            ["Party Shapes", ""],
            ["Sunrise", ""],
            ["Mono Dots", ""]
        ])
        const again = addReadyMadeColumns(columns, layers, readyMade)
        expect(again.flatMap((a) => Object.values(a.cells || {})).filter((a) => a.clipId === "Sunrise")).toHaveLength(1)
    })
})

describe("grid", () => {
    test("moods from the first version become columns", () => {
        const columns = getColumns({ moods: [{ id: "a", name: "Quiet", color: "#fff", layers: ["x", "y"] }] })
        expect(columns).toHaveLength(10)
        expect(columns[0]).toEqual({ id: "a", name: "Quiet", color: "#fff", isMood: true, cells: { layer1: { clipId: "x" }, layer2: { clipId: "y" } } })
        // only the first time
        expect(getColumns({ layers, moods: [columns[0]] })).toHaveLength(1)
    })

    const columns = [
        { id: "a", name: "", color: "", cells: { [layer1]: { clipId: "x", hue: 40 }, [layer2]: { clipId: "y" } } },
        { id: "b", name: "", color: "" },
        { id: "c", name: "", color: "", cells: { [layer1]: { clipId: "z" } } }
    ]
    const [a, b, c] = columns.map((column) => ({ layerId: layer1, columnId: column.id }))

    test("cells are moved, switched & copied", () => {
        expect(cellsOf(moveCell(columns, a, b), 3)).toEqual([
            ["", "y"],
            ["x", ""],
            ["z", ""]
        ])
        expect(cellsOf(moveCell(columns, a, c), 3)).toEqual([
            ["z", "y"],
            ["", ""],
            ["x", ""]
        ])
        expect(cellsOf(moveCell(columns, a, c, true), 3)).toEqual([
            ["x", "y"],
            ["", ""],
            ["x", ""]
        ])
        expect(moveCell(columns, a, a)).toEqual(columns)
    })
    test("several clips fill the empty cells after it", () => {
        const filled = placeClips(columns, a, ["1", "2", "3"])
        expect(filled.map((column) => column.cells?.[layer1]?.clipId)).toEqual(["1", "2", "z", "3"])
        expect(getCell(filled, a)?.hue).toBe(40)
    })
    test("items are moved within the list", () => {
        expect(moveItem(columns, "a", 1).map((x) => x.id)).toEqual(["b", "a", "c"])
        expect(moveItem(columns, "a", -1)).toBe(columns)
    })

    const clips = ["x", "y", "z"].map(clip)
    const grid = { layers, columns, clips }
    const ids = (out: any[]) => out.slice(0, 2).map((layer) => layer.clip?.clipId || "")

    test("a column clears the layers it has no clip in, unless they keep playing", () => {
        const playing = getOutLayers(grid, [], getColumnTargets(grid, "a"), 1000)
        expect(ids(playing)).toEqual(["x", "y"])
        expect(ids(getOutLayers(grid, playing, getColumnTargets(grid, "c"), 2000))).toEqual(["z", ""])

        const keeping = { ...grid, layers: layers.map((layer) => ({ ...layer, keep: layer.id === layer2 })) }
        expect(ids(getOutLayers(keeping, playing, getColumnTargets(keeping, "c"), 2000))).toEqual(["z", "y"])
        expect(ids(getOutLayers(grid, playing, getColumnTargets(grid, "b"), 2000))).toEqual(["", ""])
    })
    test("faders, hide & solo", () => {
        const opacity = (settings: any[]) => getOutLayers({ ...grid, layers: layers.map((layer, i) => ({ ...layer, ...settings[i] })) }, [], {}, 0).map((layer) => layer.opacity)
        expect(opacity([{ opacity: 0.4 }, { hidden: true }])).toEqual([0.4, 0, 1, 1])
        expect(opacity([{ opacity: 0.4 }, { solo: true }])).toEqual([0, 1, 0, 0])
    })
    test("a change of speed continues from the same place", () => {
        const playing = getOutLayers(grid, [], { [layer1]: "a" }, 1000)
        const faster = { ...grid, columns: setCell(columns, a, { clipId: "x", speed: 2 }) }
        const { startedAt } = getOutLayers(faster, playing, {}, 5000)[0].clip!
        // 4 seconds in
        expect(getDrift(4, 12, startedAt, 5000, 2)).toBeCloseTo(0)
        expect(getDrift(6, 12, startedAt, 6000, 2)).toBeCloseTo(0)
    })
    test("it keeps playing when it's removed from the grid", () => {
        const playing = getOutLayers(grid, [], { [layer1]: "a" }, 1000)
        expect(ids(getOutLayers({ ...grid, columns: setCell(columns, a, null) }, playing, {}, 2000))).toEqual(["x", ""])
    })
    test("only known settings are accepted from other devices", () => {
        expect(getValidClipSettings({ zoom: 9, speed: "2", blur: NaN, tint: "red;", path: "/etc/passwd", clipId: "x", mirror: true, hue: 90 })).toEqual({ zoom: 3, mirror: true, hue: 90 })
        expect(getValidLayerSettings({ opacity: -1, blend: "url(x)", id: "x", name: "x", hidden: 1, solo: false })).toEqual({ opacity: 0, solo: false })
    })
})

describe("master", () => {
    test("a button goes to black and back, and the other one changes it to its own", () => {
        expect(pressBlack("", "fade")).toBe("fade")
        expect(pressBlack("fade", "fade")).toBe("")
        expect(pressBlack("", "cut")).toBe("cut")
        expect(pressBlack("cut", "cut")).toBe("")
        // right away during the slow fade
        expect(pressBlack("fade", "cut")).toBe("cut")
        // slowly back from a blackout
        expect(pressBlack("cut", "fade")).toBe("")
    })

    test("a mood can always be seen, but a dimmed master stays", () => {
        expect(showMaster({ level: 0.5, black: "fade" })).toEqual({ level: 0.5, black: "" })
        expect(showMaster({ level: 0, black: "" })).toEqual({ level: 1, black: "" })
        expect(isDark({ level: 0.5, black: "" })).toBe(false)
        expect(isDark({ level: 1, black: "cut" })).toBe(true)
        expect(isDark({ level: 0, black: "" })).toBe(true)
    })
})

describe("slides as an input", () => {
    const clips = [clip("x"), SLIDES_CLIP]
    const slides = { clipId: SLIDES_CLIP.id }
    const columns = [
        { id: "a", name: "", color: "", cells: { [layer1]: slides, [layer2]: { clipId: "x" } } },
        { id: "b", name: "", color: "", cells: { [layer1]: { clipId: "x" }, [layer2]: slides } },
        { id: "c", name: "", color: "", cells: { [layer1]: slides, [layer2]: slides } }
    ]
    const grid = { layers, columns, clips }
    const ids = (out: any[]) => out.slice(0, 2).map((layer) => layer.clip?.clipId || "")
    const play = (previous: any[], columnId: string) => getOutLayers(grid, previous, getColumnTargets(grid, columnId), 1000)

    test("each column has them in another place", () => {
        const first = play([], "a")
        expect(ids(first)).toEqual(["slides", "x"])
        expect(ids(play(first, "b"))).toEqual(["x", "slides"])
        expect(ids(withoutSlides(first))).toEqual(["", "x"])
    })
    test("they are only in one layer: the last started, or the highest", () => {
        expect(ids(play([], "c"))).toEqual(["", "slides"])
        expect(ids(getOutLayers(grid, play([], "b"), { [layer1]: "a" }, 2000))).toEqual(["slides", ""])
    })
    test("a column is shown as its other clip", () => {
        expect(getColumnClip(columns[0], layers, clips)?.id).toBe("x")
        expect(getColumnClip(columns[2], layers, clips)?.id).toBe("slides")
    })
})

describe("remove all clips of a column or layer", () => {
    const columns = [
        { id: "a", name: "", color: "", cells: { [layer1]: { clipId: "x" }, [layer2]: { clipId: "y" } } },
        { id: "b", name: "", color: "", cells: { [layer1]: { clipId: "z" } } }
    ]
    const used = (all: ReturnType<typeof emptyCells>) => all.map((a) => Object.values(a.cells || {}).map((cell) => cell.clipId))

    test("the others stay", () => {
        expect(used(emptyCells(columns, { columnId: "a" }))).toEqual([[], ["z"]])
        expect(used(emptyCells(columns, { layerId: layer1 }))).toEqual([["y"], []])
    })
    test("nothing changes if it's empty", () => {
        const empty = emptyCells(columns, { columnId: "b" })
        expect(emptyCells(empty, { columnId: "b" })).toBe(empty)
    })
})
