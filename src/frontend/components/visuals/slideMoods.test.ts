import { describe, expect, test, vi } from "vitest"

vi.mock("../../stores", () => ({ activeShow: {}, showsCache: {} }))
vi.mock("./visuals", () => ({ getLiveVisuals: vi.fn(), getMoods: vi.fn(), playMood: vi.fn() }))

import { findSlideMood } from "./slideMoods"

const mood = (id: string) => ({ slideActions: [{ id: "1", triggers: ["start_mood"], actionValues: { start_mood: { id } } }] })
const clear = { slideActions: [{ id: "1", triggers: ["clear_background"] }] }
/** media: b = background, v = video with sound */
function find(slides: [object | null, string?, boolean?][], index: number) {
    return findSlideMood(
        slides.map(([actions, _, disabled]) => ({ data: { id: "", disabled, actions: actions || undefined } })),
        index,
        (id) => id !== "removed",
        (i) => (slides[i][1] === "b" ? "background" : slides[i][1] === "v" ? "content" : null)
    )
}

describe("mood of a slide", () => {
    test("counts for the slides after it", () => {
        const slides: any[] = [[null], [mood("a")], [null], [mood("b")], [null]]
        expect(slides.map((_, i) => find(slides, i))).toEqual([null, { moodId: "a", isOwn: true }, { moodId: "a", isOwn: false }, { moodId: "b", isOwn: true }, { moodId: "b", isOwn: false }])
    })
    test("until a slide with a background, or one that clears it", () => {
        expect(find([[mood("a")], [null, "b"], [null]], 2)).toBe(null)
        expect(find([[mood("a")], [clear], [null]], 2)).toBe(null)
        // but it replaces the background of its own slide
        expect(find([[mood("a"), "b"], [null]], 0)).toEqual({ moodId: "a", isOwn: true })
        expect(find([[mood("a"), "b"], [null]], 1)).toEqual({ moodId: "a", isOwn: false })
    })
    test("a video is shown, and the mood continues after it", () => {
        const slides: any[] = [[mood("a")], [null, "v"], [null]]
        expect(find(slides, 1)).toBe("video")
        expect(find(slides, 2)).toEqual({ moodId: "a", isOwn: false })
    })
    test("removed moods and disabled slides are skipped", () => {
        expect(find([[mood("a")], [mood("removed")]], 1)).toEqual({ moodId: "a", isOwn: false })
        expect(find([[mood("a")], [mood("b"), "", true], [null]], 2)).toEqual({ moodId: "a", isOwn: false })
    })
})
