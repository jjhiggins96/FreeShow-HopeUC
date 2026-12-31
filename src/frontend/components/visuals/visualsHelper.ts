import type { OutBackground } from "../../../types/Show"
import type { OutVisuals, VisualMood } from "../../../types/Visuals"

// no store imports, so this can be unit tested & used by the output helpers

export const DEFAULT_FADE = 2
export const MAX_FADE = 6

export const MOOD_COLORS = ["#1f6feb", "#8957e5", "#d63384", "#e5534b", "#e8890c", "#d4a72c", "#2da44e", "#1b9e9e"]

export function getDefaultMoods(): VisualMood[] {
    const moods: [string, string][] = [
        ["Worship", "#1f6feb"],
        ["Upbeat", "#e8890c"],
        ["Prayer", "#8957e5"],
        ["Sermon", "#1b9e9e"],
        ["Welcome", "#2da44e"]
    ]
    return moods.map(([name, color]) => ({ id: name.toLowerCase(), name, color, layers: [] }))
}

/** the last thing that was started is shown: a new background covers the visuals, until it's cleared or a visual is tapped again */
export function coverVisuals(visuals: OutVisuals | null | undefined, previous: OutBackground | null | undefined, next: OutBackground | null | undefined): OutVisuals | null {
    if (!visuals) return null

    const idOf = (a: OutBackground | null | undefined) => a?.path || a?.id || ""
    // the same background is often set again when changing slide
    const covered = !idOf(next) ? false : idOf(next) !== idOf(previous) ? true : !!visuals.covered
    return { ...visuals, covered }
}

/** seconds the video is behind (+) or ahead (-) of the shared clock, the short way around the loop */
export function getDrift(currentTime: number, duration: number, startedAt: number, now: number) {
    if (!Number.isFinite(duration) || duration <= 0) return 0
    const target = (Math.max(0, now - startedAt) / 1000) % duration
    let drift = target - currentTime
    if (drift > duration / 2) drift -= duration
    if (drift < -duration / 2) drift += duration
    return drift
}
