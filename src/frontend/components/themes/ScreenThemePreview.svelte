<script lang="ts">
    import type { OutData } from "../../../types/Output"
    import type { Resolution, Styles } from "../../../types/Settings"
    import { DEFAULT_ITEM_STYLE } from "../edit/scripts/itemHelpers"
    import Output from "../output/Output.svelte"
    import { getStyleResolution } from "../slide/getStyleResolution"

    export let styleId: string
    export let style: Styles
    export let resolution: Resolution
    export let outputId = ""
    /** show this instead of the example text */
    export let out: OutData | undefined = undefined

    const text = ["Lorem ipsum dolor sit amet,", "consectetur adipiscing elit.", "Donec eget condimentum diam,", "a sollicitudin lorem."]
    function getExample(maxLines: number): OutData {
        const lines = text.slice(0, maxLines || 10).map((value) => ({ align: "", text: [{ value, style: "" }] }))
        return { slide: { id: "tempText", tempItems: [{ style: DEFAULT_ITEM_STYLE, lines }] } }
    }
</script>

<Output {outputId} style={getStyleResolution(resolution, resolution.width, resolution.height, "fit")} styleIdOverride={styleId} outOverride={{ ...(out?.slide ? out : getExample(Number(style.lines || 0))), showWords: true }} mirror />
