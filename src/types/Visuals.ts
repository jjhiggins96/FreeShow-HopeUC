export interface VisualClip {
    id: string
    name: string
    path: string
    type: "video" | "image"
}

export interface VisualMood {
    id: string
    name: string
    color: string
    /** ids of clips, from the bottom layer to the top (only one is used for now) */
    layers: string[]
}

export interface Visuals {
    clips?: VisualClip[]
    moods?: VisualMood[]
    /** seconds */
    fade?: number
}

/** what a screen is playing (output.out.visuals) */
export interface OutVisuals {
    clipId: string
    moodId?: string
    path: string
    type: "video" | "image"
    /** keeps the same loop in step on every screen */
    startedAt: number
    /** milliseconds */
    fade: number
    /** a slide or media background was started after this, and is shown instead */
    covered?: boolean
}
