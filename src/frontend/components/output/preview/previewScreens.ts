import type { Output, Outputs } from "../../../../types/Output"
import { keysToID, sortByName, sortObject } from "../../helpers/array"

type Screen = Output & { id: string }

export function getEnabledScreens(outputs: Outputs): Screen[] {
    return sortObject(sortByName(keysToID(outputs).filter((a) => a.enabled)), "stageOutput")
}

/** screens that can be shown in the preview */
export function getPreviewScreens(outputs: Outputs): Screen[] {
    const enabled = getEnabledScreens(outputs)
    return enabled.length > 1 ? enabled.filter((a) => !a.hideFromPreview) : enabled
}

/** the one large screen, or null when all are shown */
export function getSingleScreen(screens: Screen[], special: { outputPreviewSingle?: boolean; outputPreviewId?: string }): Screen | null {
    if (!special.outputPreviewSingle || screens.length < 2) return null
    return screens.find((a) => a.id === special.outputPreviewId) || screens[0]
}
