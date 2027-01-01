import { describe, expect, it } from "vitest"
import type { Transition } from "../../types/Show"
import { getTransitionDuration, getTransitionKind, withDuration, withKind } from "./transitionKind"

const fade: Transition = { type: "fade", duration: 500, easing: "sine" }

describe("transition kinds", () => {
    it("reads the default transitions", () => {
        expect(getTransitionKind(fade, "text")).toBe("fade")
        expect(getTransitionKind(fade, "media")).toBe("dissolve")
        expect(getTransitionKind(undefined, "text")).toBe("fade")
        expect(getTransitionDuration(undefined, "media")).toBe(800)
    })

    it("reads back what it sets", () => {
        for (const kind of ["cut", "dissolve", "fade", "lyrics"] as const) expect(getTransitionKind(withKind(fade, kind, "text"), "text")).toBe(kind)
        for (const kind of ["cut", "dissolve"] as const) expect(getTransitionKind(withKind(fade, kind, "media"), "media")).toBe(kind)
        expect(getTransitionKind({ ...fade, type: "blur" }, "text")).toBe("blur")
    })

    it("remembers the speed through a cut", () => {
        const cut = withKind({ ...fade, duration: 1200 }, "cut", "text")
        expect(withKind(cut, "fade", "text").duration).toBe(1200)
        expect(withKind({ ...fade, duration: 0 }, "fade", "text").duration).toBe(500)
    })

    it("handles separate in/out/between transitions", () => {
        const specific: Transition = { ...fade, in: { type: "blur", duration: 300, easing: "sine" } }
        expect(getTransitionKind(specific, "text")).toBe("custom")

        const slower = withDuration(specific, 2000, "text")
        expect([slower.duration, slower.in?.duration, slower.in?.type]).toEqual([2000, 2000, "blur"])
        expect(specific.in?.duration).toBe(300)

        expect(withKind(specific, "dissolve", "text").in).toBeUndefined()
    })
})
