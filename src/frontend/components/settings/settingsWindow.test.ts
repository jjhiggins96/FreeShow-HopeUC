import { describe, expect, it } from "vitest"
import { fitArea } from "./settingsWindow"

const layer = { width: 1400, height: 800 }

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
