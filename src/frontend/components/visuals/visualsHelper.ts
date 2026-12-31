import type { OutBackground } from "../../../types/Show"
import type { OutVisuals, OutVisualsLayer, VisualBlend, VisualClip, VisualLayer, VisualLayerSettings, VisualMood } from "../../../types/Visuals"

// no store imports, so this can be unit tested & used by the output helpers

export const DEFAULT_FADE = 2
export const MAX_FADE = 6

export const LAYERS = 3
export const BLENDS: VisualBlend[] = ["normal", "screen", "overlay", "multiply", "difference"]
/** min, max, default */
export const LAYER_RANGES = {
    opacity: [0, 1, 1],
    brightness: [0, 2, 1],
    speed: [0.25, 3, 1],
    blur: [0, 1, 0],
    hue: [0, 360, 0],
    zoom: [1, 3, 1]
} as const
export type LayerRange = keyof typeof LAYER_RANGES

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

/** always the same number of layers, null when empty */
export function getMoodLayers(mood: VisualMood): (VisualLayer | null)[] {
    return Array.from({ length: LAYERS }, (_, i) => {
        const layer = mood.layers[i]
        return typeof layer === "string" ? newLayer(layer, i) : layer || null
    })
}

// LAYERS

const newLayer = (clipId: string, index: number): VisualLayer => ({ clipId, ...(index ? { blend: "screen" as const } : {}) })

/** an effect goes in an empty layer on top, and is removed if it's already used */
export function placeClip(layers: (VisualLayer | null)[], clip: VisualClip, selected = 0) {
    const next = [...layers]

    if (clip.isEffect) {
        const existing = next.findIndex((a) => a?.clipId === clip.id)
        if (existing > -1) {
            next[existing] = null
            return next
        }
        if (selected === 0) {
            const free = next.findIndex((a, i) => i > 0 && !a)
            selected = free < 0 ? LAYERS - 1 : free
        }
    }

    const current = next[selected]
    if (!current) next[selected] = newLayer(clip.id, selected)
    else {
        next[selected] = { ...current, clipId: clip.id, hidden: false }
        // it would only be black
        if (clip.isEffect && (current.blend || "normal") === "normal") next[selected]!.blend = "screen"
    }
    return next
}

/** keeps valid values only (they can come from another device) */
export function getValidSettings(data: any): VisualLayerSettings {
    const settings: any = {}
    Object.entries(data || {}).forEach(([key, value]) => {
        if (key in LAYER_RANGES) {
            const [min, max] = LAYER_RANGES[key as keyof typeof LAYER_RANGES]
            if (typeof value === "number" && Number.isFinite(value)) settings[key] = Math.max(min, Math.min(max, value))
        } else if (key === "mirror" || key === "hidden") settings[key] = !!value
        else if (key === "blend" && BLENDS.includes(value as VisualBlend)) settings[key] = value
        else if (key === "tint" && (value === "" || TINTS.includes(value as string))) settings[key] = value
    })
    return settings
}

/** what is sent to the screens: a clip that keeps playing continues from the same place */
export function getOutLayers(layers: (VisualLayer | null)[], clips: VisualClip[], previous: (OutVisualsLayer | null)[], now: number): (OutVisualsLayer | null)[] {
    return layers.map((layer, i) => {
        if (!layer) return null
        const current = previous[i]
        // it can have been removed from the page while it's playing
        const clip = clips.find((a) => a.id === layer.clipId) || (current?.clipId === layer.clipId ? current : null)
        if (!clip) return null

        const isSame = current?.path === clip.path
        const speedChange = (current?.speed ?? 1) / (layer.speed ?? 1)
        const startedAt = !isSame ? now : speedChange === 1 ? current.startedAt : now - (now - current.startedAt) * speedChange
        return { ...layer, path: clip.path, type: clip.type, startedAt }
    })
}

/** moods that already have a clip are left alone */
export function fillMoods(moods: VisualMood[], clips: VisualClip[], readyMade: VisualClip[]): VisualMood[] {
    return moods.map((mood) => {
        const names = READY_MADE_MOODS[mood.id]
        if (!names || getMoodLayers(mood).some((layer) => clips.some((a) => a.id === layer?.clipId))) return mood
        return {
            ...mood,
            layers: names.flatMap((name, i) =>
                readyMade
                    .filter((a) => isReadyMade(a.path, name))
                    .slice(0, 1)
                    .map((a) => newLayer(a.id, i))
            )
        }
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
export function getDrift(currentTime: number, duration: number, startedAt: number, now: number, speed = 1) {
    if (!Number.isFinite(duration) || duration <= 0) return 0
    const target = ((Math.max(0, now - startedAt) / 1000) * speed) % duration
    let drift = target - currentTime
    if (drift > duration / 2) drift -= duration
    if (drift < -duration / 2) drift += duration
    return drift
}
