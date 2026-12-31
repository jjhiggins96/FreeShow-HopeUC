<script lang="ts">
    import type { OutVisuals, OutVisualsLayer } from "../../../../types/Visuals"
    import VisualsLayer from "./VisualsLayer.svelte"

    export let data: OutVisuals | null = null

    let fade = 0
    let layers: OutVisualsLayer[] = []
    $: update(data)
    function update(data: OutVisuals | null) {
        if (data) fade = data.fade
        // the last ones have to fade out
        layers = data?.layers || layers.map((a) => ({ ...a, clip: null }))
    }
</script>

{#each layers as layer, i (layer.id)}
    <VisualsLayer {layer} covered={!!data?.covered} {fade} index={i} />
{/each}
