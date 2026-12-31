export interface VisualClip {
    id: string
    name: string
    path: string
    type: "video" | "image"
    /** on a black background, and shown on top of the other clips */
    isEffect?: boolean
}

export interface VisualMood {
    id: string
    name: string
    color: string
    /** ids of clips: a background, and an effect on top (optional) */
    layers: string[]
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

/** what a screen is playing (output.out.visuals, and output.out.visualsEffect on top) */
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
