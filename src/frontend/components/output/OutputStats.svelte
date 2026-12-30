<!-- Frames per second & graphics memory, in the corner of each display (Settings > Screens) -->

<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { dictionary, outputStats } from "../../stores"
    import { formatMemory } from "../../utils/performance"
    import { translateText } from "../../utils/language"

    let fps: number | null = null
    let frames = 0
    let start = 0
    let request = 0

    function frame(time: number) {
        request = requestAnimationFrame(frame)
        if (!start) {
            start = time
            return
        }

        frames++
        if (time - start < 1000) return
        fps = Math.round((frames * 1000) / (time - start))
        frames = 0
        start = time
    }

    onMount(() => (request = requestAnimationFrame(frame)))
    onDestroy(() => cancelAnimationFrame(request))

    // the language is loaded after the window
    $: label = translateText("screen_settings.graphics_memory", $dictionary)
</script>

<div class="stats" data-testid="output_stats">
    <p>{fps ?? "–"} FPS</p>
    {#if $outputStats?.graphicsMemoryMB}<p>{label}: {formatMemory($outputStats.graphicsMemoryMB)}</p>{/if}
</div>

<style>
    .stats {
        position: fixed;
        top: 1.5vh;
        left: 1.5vh;
        z-index: 5000;
        padding: 0.8vh 1.4vh;

        background-color: rgb(0 0 0 / 0.75);
        color: white;
        font-size: 2.4vh;
        line-height: 1.4;
        font-variant-numeric: tabular-nums;
        border-radius: 0.8vh;
        pointer-events: none;
    }
    .stats p {
        overflow: visible;
    }
</style>
