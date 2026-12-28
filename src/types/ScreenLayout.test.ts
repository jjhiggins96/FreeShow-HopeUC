import { describe, expect, it } from "vitest"
import { DEFAULT_BLEND, getBlendOpacity, getCornerMatrix, getOutputArea, getOutputPart, getScreenOutputs, getScreenSize, type Arrangement } from "./ScreenLayout"

const HD = { x: 0, y: 0, width: 1920, height: 1080 }
const other = { bounds: HD, screen: null }
const screen = (arrangement?: Arrangement) => ({ bounds: HD, screen: "1", arrangement })

describe("screen layout", () => {
    it("a single screen shows everything", () => {
        expect(getScreenOutputs(screen())).toHaveLength(1)
        expect(getOutputPart(screen(), 0)).toEqual({ ratio: null, area: { x: 0, y: 0, width: 1, height: 1 }, left: null, right: null, colorAdjust: null, corners: null })
    })

    it("mirrored outputs all show the whole picture", () => {
        const mirror = screen({ type: "mirror", columns: 3, rows: 1, outputs: [other, other] })
        expect(getScreenOutputs(mirror)).toHaveLength(3)
        expect(getScreenSize(mirror)).toEqual({ width: 1920, height: 1080 })
        expect(getOutputPart(mirror, 2)).toMatchObject({ area: { x: 0, y: 0, width: 1, height: 1 }, ratio: 1920 / 1080 })
    })

    it("grouped outputs split the picture by rows and columns", () => {
        const grouped = screen({ type: "grouped", columns: 2, rows: 2, outputs: [other, other, other] })
        expect(getScreenSize(grouped)).toEqual({ width: 3840, height: 2160 })
        expect(getOutputPart(grouped, 3).area).toEqual({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 })
    })

    it("only counts the outputs in use", () => {
        expect(getScreenOutputs(screen({ type: "mirror", columns: 2, rows: 1, outputs: [other, other, other] }))).toHaveLength(2)
    })

    it("edge blended outputs overlap", () => {
        const blend = screen({
            type: "edge_blend",
            columns: 3,
            rows: 1,
            outputs: [other, other],
            blends: [
                { ...DEFAULT_BLEND, width: 100 },
                { ...DEFAULT_BLEND, width: 300 }
            ]
        })
        expect(getScreenSize(blend).width).toBe(1920 * 3 - 400)
        expect(getOutputArea(blend, 2).x).toBe(1820 + 1620)
        const middle = getOutputPart(blend, 1)
        expect(middle.left?.size).toBeCloseTo(100 / 1920)
        expect(middle.right?.size).toBeCloseTo(300 / 1920)
        expect(getOutputPart(blend, 0).left).toBeNull()
        expect(getOutputPart(blend, 2).right).toBeNull()
    })

    it("both sides of a blend add up to full brightness", () => {
        for (const mode of ["linear", "quadratic", "cubic"] as const) {
            const blend = { ...DEFAULT_BLEND, mode, radius: 0.8 }
            const light = (position: number) => Math.pow(getBlendOpacity(blend, position), 1 + blend.intensity * 2.4)
            for (const position of [0, 0.2, 0.5, 0.7, 1]) expect(light(position) + light(1 - position)).toBeCloseTo(1)
        }
    })

    it("pins the corners", () => {
        const pinned = {
            ...screen(),
            cornerPin: {
                enabled: true,
                corners: [
                    { x: -192, y: -108 },
                    { x: 0, y: 0 },
                    { x: 0, y: 0 },
                    { x: -9999, y: 0 }
                ]
            }
        }
        const corners = getOutputPart(pinned, 0).corners!
        expect(corners[0]).toEqual({ x: 0.1, y: 0.1 })
        expect(corners[3]).toEqual({ x: 0.25, y: 1 })

        // the matrix moves each corner of the element to where it is pinned
        const m = getCornerMatrix(corners, 1000, 500).slice(9, -1).split(", ").map(Number)
        const move = (x: number, y: number) => {
            const w = m[3] * x + m[7] * y + m[15]
            return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w]
        }
        const targets = [move(0, 0), move(1000, 0), move(1000, 500), move(0, 500)]
        corners.forEach((corner, i) => {
            expect(targets[i][0]).toBeCloseTo(corner.x * 1000, 1)
            expect(targets[i][1]).toBeCloseTo(corner.y * 500, 1)
        })
    })
})
