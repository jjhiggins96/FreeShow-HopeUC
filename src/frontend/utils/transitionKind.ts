import type { Transition, TransitionData, TransitionType } from "../../types/Show"

// The transition bar shows transitions the way volunteers know them (cut, dissolve, fade), with one speed.
// Stored as the normal transition data, so everything else that uses transitions keeps working.

export type TransitionTarget = "text" | "media"
export type SimpleKind = "cut" | "dissolve" | "fade" | "lyrics"
/** "custom" = different transitions in/out/between */
export type TransitionKind = SimpleKind | Exclude<TransitionType, "none" | "fade"> | "custom"

export const DEFAULT_DURATION: { [key in TransitionTarget]: number } = { text: 500, media: 800 }

// backgrounds always blend into each other when fading
export const simpleKinds: { [key in TransitionTarget]: SimpleKind[] } = {
    text: ["cut", "dissolve", "fade", "lyrics"],
    media: ["cut", "dissolve"]
}

type Part = Partial<Transition & TransitionData>

function getParts(transition: Part | undefined, target: TransitionTarget): Part[] {
    if (!transition) return []
    const parts = [transition.in, transition.out, target === "text" ? transition.between : undefined]
    if (!parts.some(Boolean)) return [transition]
    return (target === "text" ? parts : parts.slice(0, 2)).map((a) => a || transition)
}

function getPartKind(part: Part, target: TransitionTarget): TransitionKind {
    const type = part.type || "fade"
    if (type === "none") return "cut"
    if (type === "fade") return target === "media" || part.fadeInOffset === 0 ? "dissolve" : "fade"
    return type
}

export function getTransitionKind(transition: Transition | undefined, target: TransitionTarget): TransitionKind {
    const kinds = new Set(getParts(transition, target).map((a) => getPartKind(a, target)))
    if (kinds.size > 1) return "custom"
    return [...kinds][0] || (target === "media" ? "dissolve" : "fade")
}

/** milliseconds */
export function getTransitionDuration(transition: Transition | undefined, target: TransitionTarget): number {
    const part = (target === "text" ? transition?.between : undefined) || transition?.in || transition
    return part?.duration ?? DEFAULT_DURATION[target]
}

export function withKind(transition: Transition | undefined, kind: SimpleKind, target: TransitionTarget): Transition {
    const updated: Transition = {
        type: kind === "cut" ? "none" : kind === "lyrics" ? "lyrics" : "fade",
        // a fade without any duration would look like a cut
        duration: getTransitionDuration(transition, target) || DEFAULT_DURATION[target],
        easing: transition?.easing || "sine"
    }
    if (transition?.custom) updated.custom = transition.custom
    // the next words start to show at the same time as the previous start to disappear
    if (kind === "dissolve" && target === "text") updated.fadeInOffset = 0
    return updated
}

export function withDuration(transition: Transition | undefined, duration: number, target: TransitionTarget): Transition {
    const updated: Transition = transition ? { ...transition, duration } : { ...withKind(undefined, target === "text" ? "fade" : "dissolve", target), duration }
    if (updated.in) updated.in = { ...updated.in, duration }
    if (updated.out) updated.out = { ...updated.out, duration }
    if (updated.between) updated.between = { ...updated.between, duration }
    return updated
}
