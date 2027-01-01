<script lang="ts">
    import { onDestroy } from "svelte"
    import type { OutVisuals, OutVisualsLayer } from "../../../../types/Visuals"
    import VisualsLayer from "./VisualsLayer.svelte"

    export let data: OutVisuals | null = null
    /** the words can be between the layers, and then there is one of these on each side */
    export let part: "all" | "under" | "over" = "all"
    /** ids of the layers that go over the words */
    export let above: string[] = []

    const UNCOVER_FADE = 300

    let fade = 0
    let layers: OutVisualsLayer[] = []

    // the master: black on top of all the layers, as they can't have an opacity together
    let darkness = 0
    /** milliseconds. Without any, the transition has to be removed: a new duration doesn't change one that's running. */
    let darknessFade = 0
    let timeout: NodeJS.Timeout | undefined
    onDestroy(() => clearTimeout(timeout))

    $: update(data)
    function update(data: OutVisuals | null) {
        if (data) fade = data.fade
        // the last ones have to fade out
        layers = data?.layers || layers.map((a) => ({ ...a, clip: null }))

        if (data && !data.covered) {
            clearTimeout(timeout)
            timeout = undefined
            darkness = data.black ? 1 : 1 - (data.master ?? 1)
            darknessFade = data.masterFade || 0
        } else if (darkness && !timeout) {
            // the clips shouldn't be seen on the way out
            if (darkness === 1) fade = 0
            timeout = setTimeout(() => {
                timeout = undefined
                darkness = 0
                darknessFade = UNCOVER_FADE
            }, fade)
        }
    }

    // the number is for all of them
    $: shown = layers.map((layer, index) => ({ layer, index })).filter(({ layer }) => part === "all" || above.includes(layer.id) === (part === "over"))
</script>

{#each shown as { layer, index } (layer.id)}
    <VisualsLayer {layer} covered={!!data?.covered} {fade} {index} />
{/each}
{#if layers.length && part !== "under"}
    <div class="black" style="opacity: {darkness};transition: {darknessFade ? `opacity ${darknessFade}ms linear` : 'none'};" data-testid="visuals_black" />
{/if}

<style>
    .black {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-color: black;
    }
</style>
