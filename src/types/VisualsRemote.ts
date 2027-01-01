import type { VisualCell, VisualLayer, VisualsBlack } from "./Visuals"

/** what the iPad & phone page needs to know (REMOTE channel "VISUALS") */
export interface VisualsRemoteState {
    moods: { id: string; name: string; color: string; clipId: string }[]
    /** from the bottom to the top */
    layers: VisualLayer[]
    /** the ones with clips */
    columns: { id: string; number: number; name: string; label: string; color: string; cells: { [layerId: string]: VisualCell } }[]
    /** name by id, of the clips in the grid */
    clips: { [clipId: string]: string }
    live: { moodId: string; layers: { [layerId: string]: { columnId: string; clipId: string } } }
    /** something is playing (also if something else covers it), so it can be faded out */
    playing: boolean
    /** 0 to 1, all layers together */
    master: number
    black: VisualsBlack
    locked: boolean
    outputId: string
}
