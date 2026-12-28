<!-- Every output of a screen as a box, placed like the picture they show -->

<script lang="ts">
    import type { Display } from "electron"
    import type { Output } from "../../../../types/Output"
    import { getOutputArea, getScreenOutputs, getScreenSize, type Bounds } from "../../../../types/ScreenLayout"
    import { translateText } from "../../../utils/language"
    import { getOutputName } from "./screenConfiguration"

    export let screen: Output
    export let displays: Display[]
    export let selected: number
    /** the overlap after this output */
    export let selectedBlend: number | null

    let width = 0
    let height = 0

    $: list = getScreenOutputs(screen)
    $: type = screen.arrangement?.type
    $: size = type === "mirror" ? getMirrorSize(list.map((a) => a.bounds)) : getScreenSize(screen)
    $: areas = type === "mirror" ? getMirrorAreas(list.map((a) => a.bounds)) : list.map((_, i) => getOutputArea(screen, i))
    $: overlaps = type === "edge_blend" ? areas.slice(1).map((area, i) => ({ x: area.x, y: 0, width: areas[i].x + areas[i].width - area.x, height: area.height })) : []

    // the same picture side by side, all with the same height
    const GAP = 120
    const HEIGHT = 1080
    const scaleWidth = (a: Bounds) => (a.width / (a.height || 1)) * HEIGHT
    const getMirrorSize = (bounds: Bounds[]) => ({ width: bounds.reduce((total, a) => total + scaleWidth(a) + GAP, -GAP), height: HEIGHT })
    const getMirrorAreas = (bounds: Bounds[]): Bounds[] => bounds.map((a, i) => ({ x: bounds.slice(0, i).reduce((total, b) => total + scaleWidth(b) + GAP, 0), y: 0, width: scaleWidth(a), height: HEIGHT }))

    $: scale = Math.min((width - 60) / size.width, (height - 40) / size.height, 0.25)
    const getStyle = (area: Bounds, zoom: number) => `left: ${area.x * zoom}px;top: ${area.y * zoom}px;width: ${area.width * zoom}px;height: ${area.height * zoom}px;`

    function select(index: number) {
        selected = index
        selectedBlend = null
    }
</script>

<div class="canvas" bind:clientWidth={width} bind:clientHeight={height}>
    {#if scale > 0}
        <div class="picture" style="width: {size.width * scale}px;height: {size.height * scale}px;" data-testid="screen_outputs">
            {#each list as output, i}
                <button class="output" class:selected={selectedBlend === null && selected === i} class:placeholder={output.placeholder} style={getStyle(areas[i], scale)} on:click={() => select(i)}>
                    <span>{getOutputName(screen, output, displays)}</span>
                </button>
            {/each}
            {#each overlaps as overlap, i}
                <button class="overlap" class:selected={selectedBlend === i} style={getStyle(overlap, scale)} data-title={translateText("screen_configuration.edge_blend")} on:click={() => (selectedBlend = i)} />
            {/each}
        </div>
    {/if}
</div>

<style>
    .canvas {
        display: flex;
        align-items: center;
        justify-content: center;
        flex: 1;
        min-height: 120px;
        overflow: hidden;
        background-color: black;
    }

    .picture {
        position: relative;
    }

    button {
        position: absolute;
        padding: 0;
        color: white;
        font: inherit;
        cursor: pointer;
    }

    .output {
        display: flex;
        justify-content: center;
        padding: 6px;

        background-color: #6a6a6a;
        border: 1px solid #a5a5a5;
        font-size: 0.75em;
        overflow: hidden;
    }
    .output.placeholder {
        background-color: #464646;
        border-style: dashed;
    }
    .output span {
        max-width: 100%;
        height: fit-content;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .output.selected {
        outline: 2px solid var(--secondary);
        outline-offset: -1px;
        z-index: 1;
    }

    .overlap {
        z-index: 2;
        min-width: 10px;
        border: none;
        background: repeating-linear-gradient(135deg, rgb(255 255 255 / 0.45) 0 3px, rgb(0 0 0 / 0.35) 3px 7px);
    }
    .overlap:hover,
    .overlap.selected {
        outline: 2px solid var(--secondary);
    }
</style>
