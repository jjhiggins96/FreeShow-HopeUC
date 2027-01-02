import type { OutBackground } from "../../../types/Show"
import type { OutVisuals, OutVisualsLayer, VisualBlend, VisualClip, VisualMood, VisualsBlack } from "../../../types/Visuals"

// no store imports, so this can be unit tested & used by the output helpers

export const DEFAULT_FADE = 2
export const MAX_FADE = 6

/** width of the columns: min, max, default */
export const CELL_SIZES = [80, 220, 118] as const
export const MAX_LAYERS = 8

export const BLENDS: VisualBlend[] = ["normal", "plus-lighter", "screen", "lighten", "overlay", "color-dodge", "multiply", "darken", "difference"]
/** min, max, default */
export const CLIP_RANGES = {
    brightness: [0, 2, 1],
    speed: [0.25, 3, 1],
    blur: [0, 1, 0],
    hue: [0, 360, 0],
    zoom: [0.1, 3, 1],
    rotation: [-180, 180, 0],
    x: [-1, 1, 0],
    y: [-1, 1, 0]
} as const
export type ClipRange = keyof typeof CLIP_RANGES

/** an input that can be put in the grid like a clip, and is always in the library */
export const SLIDES_CLIP: VisualClip = { id: "slides", name: "Slides", path: "", type: "slides" }
export const isSlides = (clip: { type: VisualClip["type"] } | null | undefined) => clip?.type === "slides"
export const withoutSlides = (layers: OutVisualsLayer[]) => layers.map((a) => (isSlides(a.clip) ? { ...a, clip: null } : a))

/** when the lyrics go through the visuals, they are only seen where the slides are in something that's playing */
export const areWordsHidden = (isLyricsFlow: boolean, visuals: OutVisuals | null | undefined) => isLyricsFlow && !visuals?.layers?.some((a) => isSlides(a.clip))

export const MOOD_COLORS = ["#1f6feb", "#8957e5", "#d63384", "#e5534b", "#e8890c", "#d4a72c", "#2da44e", "#1b9e9e"]
/** white = black & white */
export const TINTS = ["#ffffff", ...MOOD_COLORS]

export function getDefaultMoods(): VisualMood[] {
    const moods: [string, string][] = [
        ["Worship", "#1f6feb"],
        ["Upbeat", "#e8890c"],
        ["Prayer", "#8957e5"],
        ["Sermon", "#1b9e9e"],
        ["Welcome", "#2da44e"]
    ]
    return moods.map(([name, color]) => ({ id: name.toLowerCase(), name, color, isMood: true }))
}

// public/visuals, in the order they are shown (new ones that aren't listed go last)
const READY_MADE = ["Aurora", "Violet Smoke", "Teal Drift", "Sunrise", "Party Shapes", "Pop Circles", "Rainbow Waves", "Triangles", "Kaleidoscope", "Colour Tiles", "Neon Tunnel", "Stage Colour", "Mono Stripes", "Mono Rings", "Mono Dots", "Mono Squares", "Mono Cubes", "Mono Silk", "Dust", "Light Rays", "Haze", "Bokeh", "Sparkle", "Embers", "Confetti", "White Shapes"]
const fileNameOf = (path: string) => (path.split(/[\\/]/).pop() || "").replace(/\.\w+$/, "")
// "Aurora 2" if there was another file with that name
export const isReadyMade = (path: string, name: string) => fileNameOf(path).replace(/ \d+$/, "") === name

/** empty if it's another file */
export const getReadyMadeName = (path: string) => READY_MADE.find((name) => isReadyMade(path, name)) || ""

// from this one on they are see-through
const FIRST_EFFECT = READY_MADE.indexOf("Dust")
export function getReadyMadeType(path: string) {
    const name = /\.mp4$/i.test(path) ? getReadyMadeName(path) : ""
    if (!name) return ""
    return READY_MADE.indexOf(name) < FIRST_EFFECT ? "backgrounds" : "effects"
}

export function sortReadyMade(paths: string[]) {
    const position = (path: string) => READY_MADE.findIndex((name) => isReadyMade(path, name)) >>> 0
    return [...paths].sort((a, b) => position(a) - position(b))
}

/** the last thing that was started is shown: a new background covers the visuals, until it's cleared or a visual is tapped again */
export function coverVisuals(visuals: OutVisuals | null | undefined, previous: OutBackground | null | undefined, next: OutBackground | null | undefined): OutVisuals | null {
    if (!visuals) return null

    const idOf = (a: OutBackground | null | undefined) => a?.path || a?.id || ""
    // the same background is often set again when changing slide
    const covered = !idOf(next) ? false : idOf(next) !== idOf(previous) ? true : !!visuals.covered
    return { ...visuals, covered }
}

export type Master = { level: number; black: VisualsBlack }
export const FULL_MASTER: Master = { level: 1, black: "" }
const OFF_LEVEL = 0.05

/** nothing can be seen, whatever is started */
export const isDark = ({ level, black }: Master) => !!black || level < OFF_LEVEL
export const showMaster = ({ level }: Master): Master => ({ level: level < OFF_LEVEL ? 1 : level, black: "" })

/** the same button brings it back, and the other one changes how it's done */
export function pressBlack(black: VisualsBlack, button: "fade" | "cut"): VisualsBlack {
    if (button === "fade") return black ? "" : "fade"
    return black === "cut" ? "" : "cut"
}

/** seconds the video is behind (+) or ahead (-) of the shared clock, the short way around the loop */
export function getDrift(currentTime: number, duration: number, startedAt: number, now: number, speed = 1) {
    if (!Number.isFinite(duration) || duration <= 0) return 0
    const target = ((Math.max(0, now - startedAt) / 1000) * speed) % duration
    let drift = target - currentTime
    if (drift > duration / 2) drift -= duration
    if (drift < -duration / 2) drift += duration
    return drift
}
