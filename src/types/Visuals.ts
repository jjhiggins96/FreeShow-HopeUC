export interface VisualClip {
    id: string
    name: string
    path: string
    type: "video" | "image"
    /** on a black background, and shown on top of the other clips */
    isEffect?: boolean
}

export type VisualBlend = "normal" | "screen" | "overlay" | "multiply" | "difference"

export interface VisualLayerSettings {
    /** how it's mixed with the layers below ("screen" makes black see-through) */
    blend?: VisualBlend
    opacity?: number
    brightness?: number
    speed?: number
    /** 0 to 1 */
    blur?: number
    /** degrees */
    hue?: number
    zoom?: number
    mirror?: boolean
    /** hex, everything in this color (white = black & white) */
    tint?: string
    hidden?: boolean
}

export interface VisualLayer extends VisualLayerSettings {
    clipId: string
}

export interface VisualMood {
    id: string
    name: string
    color: string
    /** from the bottom to the top (only the id of the clip in the first version) */
    layers: (VisualLayer | string | null)[]
}

export interface Visuals {
    clips?: VisualClip[]
    moods?: VisualMood[]
    /** seconds */
    fade?: number
    /** the ready-made clips have been added */
    readyMade?: boolean
}

/** paths of the ready-made clips, after they're copied into the media bin */
export interface ReadyMadeVisuals {
    backgrounds: string[]
    effects: string[]
}

export interface OutVisualsLayer extends VisualLayer {
    path: string
    type: "video" | "image"
    /** keeps the same loop in step on every screen */
    startedAt: number
}

/** what a screen is playing (output.out.visuals) */
export interface OutVisuals {
    moodId?: string
    /** from the bottom to the top, null if it's empty */
    layers: (OutVisualsLayer | null)[]
    /** milliseconds */
    fade: number
    /** a slide or media background was started after this, and is shown instead */
    covered?: boolean
}
