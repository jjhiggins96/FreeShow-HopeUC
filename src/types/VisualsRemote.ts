/** what the iPad & phone page needs to know (REMOTE channel "VISUALS") */
export interface VisualsRemoteState {
    moods: { id: string; name: string; color: string; clipId: string }[]
    clips: { id: string; name: string }[]
    /** null when nothing is playing, or something else covers it */
    live: { clipId: string; moodId: string } | null
    /** something is playing, so it can be faded out */
    playing: boolean
    locked: boolean
    outputId: string
}
