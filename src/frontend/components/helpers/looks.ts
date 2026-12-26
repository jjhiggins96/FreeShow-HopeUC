// Looks: saved presets of what every screen shows, switched all at once.
// The live look is written to the outputs, so the output windows need no knowledge of looks.

import type { LookOutput } from "../../../types/Looks"
import type { Output, Outputs } from "../../../types/Output"
import type { Styles } from "../../../types/Settings"

export const DEFAULT_LOOK = "default"

/** rows in the looks grid, listed from the top layer to the bottom layer */
export const LOOK_LAYERS = ["overlays", "effects", "slide", "standalone", "background"] as const
export type LookLayer = (typeof LOOK_LAYERS)[number]

const DEFAULT_LAYERS = ["background", "slide", "overlays"]

/** active layers of a screen: the live look is used before the style */
export function getOutputLayers(output: Output | null | undefined, style: Styles | null | undefined): string[] {
    if (Array.isArray(output?.lookLayers)) return output!.lookLayers
    return Array.isArray(style?.layers) ? style!.layers : [...DEFAULT_LAYERS]
}

/** layers of a screen in a look that might not be live */
export function getLookLayers(look: LookOutput | undefined, style: Styles | null | undefined): string[] {
    return getOutputLayers({ lookLayers: look?.layers } as Output, style)
}

export function isLayerShown(layers: string[], layer: LookLayer): boolean {
    if (layer === "effects") return !layers.includes("!effects")
    // foreground media is always shown when the background is
    if (layer === "standalone") return layers.includes("background") || !layers.includes("!standalone")
    return layers.includes(layer)
}

export function setLayerShown(layers: string[], layer: LookLayer, shown: boolean): string[] {
    const hiddenKey = layer === "effects" || layer === "standalone" ? `!${layer}` : ""
    const key = hiddenKey || layer
    const newLayers = layers.filter((a) => a !== key)

    if (hiddenKey ? !shown : shown) newLayers.push(key)
    return newLayers
}

/** the style a screen has when no look changes it */
export function getOwnStyle(output: Output): string {
    const current = output.style || ""
    // the style has been changed by hand since the look was applied
    if (!output.lookStyle || output.lookStyle.applied !== current) return current
    return output.lookStyle.base
}

/** changes the outputs to match the look (none = default), and returns the ids that got a new style */
export function applyLook(outputs: Outputs, lookOutputs: { [outputId: string]: LookOutput } | null, styles: { [id: string]: Styles }): string[] {
    const restyled: string[] = []

    Object.entries(outputs).forEach(([id, output]) => {
        if (output.stageOutput) return

        const look = lookOutputs?.[id]
        const base = getOwnStyle(output)
        const lookStyle = look?.style && styles[look.style] ? look.style : ""
        const newStyle = lookStyle || base

        if (lookStyle) output.lookStyle = { applied: lookStyle, base }
        else delete output.lookStyle

        if (Array.isArray(look?.layers)) output.lookLayers = [...look!.layers]
        else delete output.lookLayers

        if ((output.style || "") === newStyle) return
        output.style = newStyle
        restyled.push(id)
    })

    return restyled
}
