<script lang="ts">
    import type { OutVisuals } from "../../../../types/Visuals"
    import { LAYERS } from "../../visuals/visualsHelper"
    import VisualsLayer from "./VisualsLayer.svelte"

    export let data: OutVisuals | null = null

    let fade = 0
    $: if (data) fade = data.fade
</script>

{#each { length: LAYERS } as _, i}
    <VisualsLayer data={data?.layers?.[i] || null} covered={!!data?.covered} {fade} index={i} />
{/each}
