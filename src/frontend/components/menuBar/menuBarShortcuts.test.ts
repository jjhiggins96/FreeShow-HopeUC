import { describe, expect, it } from "vitest"
import { findMenuShortcut } from "./menuBarShortcuts"

const press = (code: string, key: string, modifiers = "") => findMenuShortcut({ code, shiftKey: modifiers.includes("shift"), altKey: modifiers.includes("alt"), ctrlKey: modifiers.includes("ctrl") }, key)?.id

describe("menu bar shortcuts", () => {
    it("finds letters when Option changes the character", () => {
        expect(press("KeyN", "˜", "alt")).toBe("new_event")
        expect(press("KeyP", "π", "alt")).toBe("preview_first")
    })

    it("follows the keyboard layout", () => {
        // the "n" key on a Dvorak keyboard
        expect(press("KeyL", "n", "alt")).toBe("new_event")
        expect(press("KeyN", "b", "alt")).toBeUndefined()
    })

    it("tells the numbers apart by their modifiers", () => {
        expect(press("Digit1", "1")).toBe("toggle_audience")
        expect(press("Digit1", "¡", "alt")).toBe("configure_screens")
        expect(press("Digit1", "1", "ctrl")).toBe("show")
        expect(press("Digit1", "!", "shift")).toBeUndefined()
    })

    it("leaves other shortcuts alone", () => {
        expect(press("KeyC", "c")).toBeUndefined()
        expect(press("KeyN", "n")).toBeUndefined()
        expect(press("ArrowDown", "ArrowDown", "shift")).toBeUndefined()
    })
})
