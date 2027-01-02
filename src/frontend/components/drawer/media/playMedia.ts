import { get } from "svelte/store"
import type { OutData } from "../../../../types/Output"
import type { OutBackground, ShowType } from "../../../../types/Show"
import { media, outputs, styles } from "../../../stores"
import { getMediaLayerType, getMediaStyle } from "../../helpers/media"
import { getAllActiveOutputs, setOutput } from "../../helpers/output"
import { clearSlide } from "../../output/clear"
import { stageMedia, unstageMedia } from "../../output/preview/slidePreview"

type MediaFile = { path: string; type: ShowType; isProvider?: boolean }

const getLayerType = (path: string) => getMediaLayerType(path, getMediaStyle(get(media)[path], undefined))

function getBackground({ path, type, isProvider }: MediaFile, outputId: string) {
    const layerType = getLayerType(path)
    const mediaStyle = getMediaStyle(get(media)[path], get(styles)[get(outputs)[outputId]?.style || ""])
    return { path, type, loop: !isProvider && layerType !== "foreground", muted: layerType === "background", startAt: 0, ...mediaStyle, isStandalone: layerType === "foreground" }
}

/** on all active screens */
export function playMedia(file: MediaFile) {
    unstageMedia(file.path)
    if (getLayerType(file.path) === "foreground") clearSlide(true)
    getAllActiveOutputs().forEach(({ id }) => setOutput("background", getBackground(file, id), false, id))
}

/** look at it in the preview first */
export function previewMedia(file: MediaFile, play = () => playMedia(file)) {
    const getOut = (live: OutData, outputId: string): OutData => {
        const background = getBackground(file, outputId)
        return { ...live, background: { ...background, muted: true } as OutBackground, visuals: null, ...(background.isStandalone ? { slide: null } : {}) }
    }
    stageMedia({ id: file.path, getOut, play })
}
