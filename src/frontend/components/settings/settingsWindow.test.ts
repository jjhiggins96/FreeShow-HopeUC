import { describe, expect, it } from "vitest"
import { centerArea, fitArea } from "./settingsWindow"

const layer = { width: 1400, height: 800 }

describe("centerArea", () => {
    it("is in the middle", () => {
        expect(centerArea(layer)).toEqual({ x: 210, y: 100, width: 980, height: 600 })
    })

    it("is smaller in a small app window", () => {
        expect(centerArea({ width: 1000, height: 600 })).toEqual({ x: 100, y: 60, width: 800, height: 480 })
        expect(centerArea({ width: 400, height: 200 })).toEqual({ x: 0, y: 0, width: 400, height: 200 })
    })
})

describe("fitArea", () => {
    it("keeps an area that fits", () => {
        const area = { x: 100, y: 50, width: 860, height: 600 }
        expect(fitArea(area, layer)).toEqual(area)
    })

    it("moves it back inside", () => {
        expect(fitArea({ x: -50, y: 900, width: 860, height: 600 }, layer)).toEqual({ x: 0, y: 200, width: 860, height: 600 })
    })

    it("limits the size", () => {
        expect(fitArea({ x: 0, y: 0, width: 10, height: 10 }, layer)).toEqual({ x: 0, y: 0, width: 480, height: 280 })
        expect(fitArea({ x: 100, y: 100, width: 5000, height: 5000 }, layer)).toEqual({ x: 0, y: 0, width: 1400, height: 800 })
    })
})
