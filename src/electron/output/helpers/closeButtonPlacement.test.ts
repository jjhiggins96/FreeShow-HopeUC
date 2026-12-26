import { describe, expect, it } from "vitest"
import { findCloseButton, type ScreenWindow } from "./closeButtonPlacement"

const computer = { x: 0, y: 0, width: 1440, height: 900 }
const projector = { x: 1440, y: 0, width: 1920, height: 1080 }
const appBounds = { x: 100, y: 100, width: 800, height: 600 }

const screenWindow = (id: string, bounds = computer, more: Partial<ScreenWindow> = {}): ScreenWindow => ({ id, bounds, alwaysOnTop: true, focused: false, order: 1, ...more })
const place = (windows: ScreenWindow[], cursor = { x: 500, y: 500 }, appDisplay: typeof computer | null = computer) => findCloseButton({ cursor, windows, appBounds, appDisplay })
const find = (...args: Parameters<typeof place>) => place(...args)?.id

describe("screen close button", () => {
    it("shows on a screen that opened on the computer", () => {
        expect(find([screenWindow("main")])).toBe("main")
    })

    it("never shows on the projector", () => {
        expect(find([screenWindow("main", projector)], { x: 2000, y: 500 })).toBeUndefined()
    })

    it("never shows when the app is not on the computer's main display", () => {
        expect(find([screenWindow("main")], undefined, null)).toBeUndefined()
    })

    it("stays on the computer when the window reaches the projector", () => {
        const wide = screenWindow("wide", { x: 0, y: 0, width: 3000, height: 900 })
        expect(place([wide])?.button).toEqual({ x: 1376, y: 16, width: 48, height: 48 })
        expect(place([wide], { x: 2000, y: 500 })).toBeNull()
    })

    it("can be seen when the screen is larger than the computer's display", () => {
        expect(place([screenWindow("main", { x: 0, y: 0, width: 1920, height: 1080 })])?.button).toEqual({ x: 1376, y: 16, width: 48, height: 48 })
    })

    it("needs the mouse over the screen", () => {
        expect(find([screenWindow("small", { x: 0, y: 0, width: 300, height: 200 })])).toBeUndefined()
    })

    it("closes the one in front first", () => {
        expect(find([screenWindow("a", computer, { order: 2 }), screenWindow("b")])).toBe("a")
        expect(find([screenWindow("a", computer, { order: 2, alwaysOnTop: false }), screenWindow("b")])).toBe("b")
    })

    it("does not float over the app when the screen can be behind it", () => {
        const behind = screenWindow("a", computer, { alwaysOnTop: false })
        expect(find([behind])).toBeUndefined()
        expect(find([behind], { x: 1200, y: 50 })).toBe("a")
        expect(find([{ ...behind, focused: true }])).toBe("a")
    })

    it("sits in the top right corner", () => {
        expect(place([screenWindow("small", { x: 400, y: 400, width: 300, height: 200 })])?.button).toEqual({ x: 636, y: 416, width: 48, height: 48 })
    })
})
