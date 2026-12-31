import type { OutBackground } from "../../../types/Show"
import type { OutVisuals, VisualClip, VisualMood } from "../../../types/Visuals"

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

// public/visuals, in the order they are shown (new ones that aren't listed go last)
const READY_MADE = ["Aurora", "Violet Smoke", "Teal Drift", "Sunrise", "Party Shapes", "Pop Circles", "Rainbow Waves", "Triangles", "Kaleidoscope", "Colour Tiles", "Neon Tunnel", "Stage Colour", "Mono Stripes", "Mono Rings", "Mono Dots", "Mono Squares", "Mono Cubes", "Mono Silk", "Dust", "Light Rays", "Haze", "Bokeh", "Sparkle", "Embers", "Confetti", "White Shapes"]
const READY_MADE_MOODS: { [moodId: string]: string[] } = {
    worship: ["Aurora", "Light Rays"],
    upbeat: ["Party Shapes"],
    prayer: ["Violet Smoke", "Dust"],
    sermon: ["Teal Drift"],
    welcome: ["Rainbow Waves", "Confetti"]
}

const fileNameOf = (path: string) => (path.split(/[\\/]/).pop() || "").replace(/\.\w+$/, "")
// "Aurora 2" if there was another file with that name
const isReadyMade = (path: string, name: string) => fileNameOf(path).replace(/ \d+$/, "") === name

export function sortReadyMade(paths: string[]) {
    const position = (path: string) => READY_MADE.findIndex((name) => isReadyMade(path, name)) >>> 0
    return [...paths].sort((a, b) => position(a) - position(b))
}

/** moods that already have a clip are left alone */
export function fillMoods(moods: VisualMood[], clips: VisualClip[], readyMade: VisualClip[]): VisualMood[] {
    return moods.map((mood) => {
        const names = READY_MADE_MOODS[mood.id]
        if (!names || mood.layers.some((id) => clips.some((a) => a.id === id))) return mood
        return { ...mood, layers: names.flatMap((name) => readyMade.find((a) => isReadyMade(a.path, name))?.id || []) }
    })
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
