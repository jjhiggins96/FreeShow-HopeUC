<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import type { OutVisuals, OutVisualsLayer } from "../../../../types/Visuals"
    import { isSlides, withoutSlides } from "../../visuals/visualsHelper"
    import VisualsLayer from "./VisualsLayer.svelte"
    import { getFilter, getTintMatrix, getTransform } from "./visualsLook"

    // The words are in the slot. They go on top, or in the layers if the slides are in the grid.

    export let data: OutVisuals | null = null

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

    // WORDS

    const tintId = `tint-${uid()}`
    let width = 0
    $: slidesLayer = (data && !data.covered && data.layers.find((a) => isSlides(a.clip))) || null
    $: look = slidesLayer?.clip || null
    $: wordsStyle = slidesLayer && look ? `opacity: ${slidesLayer.opacity};transition: opacity 200ms linear;mix-blend-mode: ${slidesLayer.blend};filter: ${getFilter(look, tintId, width)};${getTransform(look, width, false)}` : ""

    // the items are moved when the order changes, so the clips keep playing
    type Entry = { id: string; index?: number; layer?: OutVisualsLayer }
    $: entries = getEntries(layers, slidesLayer?.id || "", !!data?.withWords)
    function getEntries(layers: OutVisualsLayer[], slidesId: string, withWords: boolean): Entry[] {
        const list: Entry[] = withoutSlides(layers).map((layer, index) => ({ id: `layer_${layer.id}`, index, layer }))
        const place = slidesId ? layers.findIndex((a) => a.id === slidesId) + 1 : list.length
        const black = { id: "black" }
        if (!withWords) return [...list, black, { id: "words" }]
        return [...list.slice(0, place), { id: "words" }, ...list.slice(place), black]
    }
</script>

{#each entries as { id, index, layer } (id)}
    {#if layer}
        <VisualsLayer {layer} covered={!!data?.covered} {fade} {index} />
    {:else if id === "words"}
        {#if look?.tint}
            <svg width="0" height="0"><filter id={tintId} color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values={getTintMatrix(look.tint)} /></filter></svg>
        {/if}
        <slot {wordsStyle} />
    {:else if layers.length}
        <div class="black" style="opacity: {darkness};transition: {darknessFade ? `opacity ${darknessFade}ms linear` : 'none'};" data-testid="visuals_black" />
    {/if}
{/each}
<div class="size" bind:clientWidth={width} />

<style>
    svg {
        position: absolute;
    }
    .size {
        position: absolute;
        inset: 0;
        visibility: hidden;
        pointer-events: none;
    }
    .black {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-color: black;
    }
</style>
