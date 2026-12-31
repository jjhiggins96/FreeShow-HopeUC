import type { VisualLayer } from "./Visuals"

/** what the iPad & phone page needs to know (REMOTE channel "VISUALS") */
export interface VisualsRemoteState {
    moods: { id: string; name: string; color: string; clipId: string }[]
    clips: { id: string; name: string }[]
    effects: { id: string; name: string }[]
    /** what can be seen, from the bottom to the top (null if it's empty) */
    layers: ((VisualLayer & { name: string }) | null)[]
    liveMood: string
    /** something is playing (also if something else covers it), so it can be faded out */
    playing: boolean
    locked: boolean
    outputId: string
}
