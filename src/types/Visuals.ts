export interface VisualClip {
    id: string
    name: string
    path: string
    type: "video" | "image"
    /** on a black background, and shown on top of the other clips */
    isEffect?: boolean
}

export type VisualBlend = "normal" | "plus-lighter" | "screen" | "lighten" | "overlay" | "color-dodge" | "multiply" | "darken" | "difference"

/** how a clip in the grid looks */
export interface VisualClipSettings {
    brightness?: number
    speed?: number
    /** 0 to 1 */
    blur?: number
    /** degrees */
    hue?: number
    zoom?: number
    /** -1 to 1, of the size of the screen */
    x?: number
    y?: number
    /** degrees */
    rotation?: number
    mirror?: boolean
    /** hex, everything in this color (white = black & white) */
    tint?: string
}

export interface VisualCell extends VisualClipSettings {
    clipId: string
}

export interface VisualLayerSettings {
    /** how it's mixed with the layers below ("screen" makes black see-through) */
    blend?: VisualBlend
    opacity?: number
    hidden?: boolean
    /** hides the layers that don't have this */
    solo?: boolean
    /** keeps playing when a column is started */
    keep?: boolean
}

/** a row of the grid */
export interface VisualLayer extends VisualLayerSettings {
    id: string
    name: string
}

/** a column of the grid: started all at once, also with a mood button */
export interface VisualMood {
    id: string
    name: string
    color: string
    /** has a mood button */
    isMood?: boolean
    /** the clips, by the id of the layer */
    cells?: { [layerId: string]: VisualCell }
    /** ids of clips, from the first version */
    layers?: string[]
}

/** the order of the signal: visuals go behind the slides, or the words go through the visuals (as a layer) */
export type VisualsFlow = "background" | "lyrics"

export interface Visuals {
    flow?: VisualsFlow
    clips?: VisualClip[]
    /** from the bottom to the top */
    layers?: VisualLayer[]
    /** the columns */
    moods?: VisualMood[]
    /** seconds */
    fade?: number
    /** the ready-made clips have been added to the grid */
    readyMadeGrid?: boolean
    /** width of the columns */
    cellSize?: number
}

/** paths of the ready-made clips, after they're copied into the media bin */
export interface ReadyMadeVisuals {
    backgrounds: string[]
    effects: string[]
    /** names of the ones that couldn't be copied */
    failed: string[]
    isDiskFull?: boolean
}

export interface OutVisualsClip extends VisualCell {
    path: string
    type: "video" | "image"
    /** the column it was started from */
    columnId: string
    /** keeps the same loop in step on every screen */
    startedAt: number
}

export interface OutVisualsLayer {
    id: string
    blend: VisualBlend
    /** 0 when it's hidden */
    opacity: number
    clip: OutVisualsClip | null
}

/** the words as a layer of the visuals, the same on all screens */
export interface OutVisualsLyrics {
    blend: VisualBlend
    /** 0 when they are hidden */
    opacity: number
    /** hidden because another layer is shown alone */
    isMuted: boolean
    /** ids of the layers on top of them */
    above: string[]
}

/** "fade" goes slowly to black, and "cut" right away */
export type VisualsBlack = "" | "fade" | "cut"

/** what a screen is playing (output.out.visuals) */
export interface OutVisuals {
    /** the last started column, as long as no other clip is started */
    moodId?: string
    /** from the bottom to the top */
    layers: OutVisualsLayer[]
    /** milliseconds */
    fade: number
    /** a slide or media background was started after this, and is shown instead */
    covered?: boolean
    /** the brightness of all layers together, 0 to 1 */
    master?: number
    /** nothing but black behind the words, until it's turned off again */
    black?: VisualsBlack
    /** milliseconds, for the last change of the two above */
    masterFade?: number
}
