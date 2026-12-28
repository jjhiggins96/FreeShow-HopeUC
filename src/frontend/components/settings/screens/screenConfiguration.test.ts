import { describe, expect, it, vi } from "vitest"

vi.mock("../../../stores", () => ({}))
vi.mock("../../../utils/language", () => ({ translateText: (a: string) => a }))
vi.mock("../../../utils/request", () => ({ send: () => null }))
vi.mock("../../helpers/array", () => ({}))
vi.mock("../../helpers/output", () => ({}))
vi.mock("../../menuBar/menuBar", () => ({}))

import { getDisplay, getTarget, getTargetBounds } from "./screenConfiguration"

const displays = [
    { id: 1, bounds: { x: 0, y: 0, width: 1440, height: 900 } },
    { id: 2, bounds: { x: 1440, y: 0, width: 3840, height: 1080 } }
] as any[]

describe("screen configuration", () => {
    it("finds the display of an output that fills a part of it", () => {
        expect(getDisplay({ bounds: { x: 3360, y: 0, width: 1920, height: 1080 }, screen: null }, displays)?.id).toBe(2)
        expect(getDisplay({ bounds: { x: 9000, y: 0, width: 1920, height: 1080 }, screen: null }, displays)).toBeNull()
        expect(getDisplay({ bounds: displays[1].bounds, screen: "2", placeholder: true }, displays)).toBeNull()
    })

    it("splits a display", () => {
        const { bounds } = displays[1]
        expect(getTarget(bounds, bounds)).toBe("1x1_1")
        const right = getTargetBounds("2x1_2", bounds)!
        expect(right).toEqual({ x: 3360, y: 0, width: 1920, height: 1080 })
        expect(getTarget(right, bounds)).toBe("2x1_2")
        expect(getTarget({ ...right, width: 1000 }, bounds)).toBe("custom")
    })
})
