<!-- The window of an output: shows its part of the screen, blended with its neighbours, color adjusted & with pinned corners -->

<script lang="ts">
    import { getBlendOpacity, getCornerMatrix, type EdgeBlend, type OutputPart } from "../../../types/ScreenLayout"

    export let part: OutputPart | null = null

    let windowWidth = 0
    let windowHeight = 0

    $: area = part?.area || { x: 0, y: 0, width: 1, height: 1 }
    $: pictureStyle = part?.ratio ? fitStyle(part.ratio, windowWidth, windowHeight) : `left: ${(-area.x / area.width) * 100}%;top: ${(-area.y / area.height) * 100}%;width: ${100 / area.width}%;height: ${100 / area.height}%;`

    // a mirrored display can have another shape than the first one
    function fitStyle(ratio: number, width: number, height: number) {
        if (!width || !height || Math.abs(width / height - ratio) < 0.01) return "inset: 0;"
        const fitWidth = Math.min(width, height * ratio)
        const fitHeight = fitWidth / ratio
        return `left: ${(width - fitWidth) / 2}px;top: ${(height - fitHeight) / 2}px;width: ${fitWidth}px;height: ${fitHeight}px;`
    }

    // EDGE BLEND

    const STEPS = 24
    $: mask = part?.left || part?.right ? `linear-gradient(90deg, ${[...fade(part.left, false), ...fade(part.right, true)].join(", ")})` : ""
    function fade(blend: (EdgeBlend & { size: number }) | null, atEnd: boolean) {
        if (!blend) return [`#000 ${atEnd ? 100 : 0}%`]
        const stops = Array.from({ length: STEPS + 1 }, (_, i) => ({ opacity: getBlendOpacity(blend, i / STEPS), x: (i / STEPS) * blend.size * 100 }))
        const list = atEnd ? stops.map((a) => ({ ...a, x: 100 - a.x })).reverse() : stops
        return list.map((a) => `rgb(0 0 0 / ${a.opacity.toFixed(4)}) ${a.x.toFixed(3)}%`)
    }

    $: blackLevel = Math.max(part?.left?.blackLevel || 0, part?.right?.blackLevel || 0)

    // COLOR

    $: color = part?.colorAdjust
    $: contrast = 1 + (color?.contrast || 0)
    $: offset = (1 - contrast) / 2 + (color?.brightness || 0) / 2
    $: channels = [color?.red, color?.green, color?.blue].map((value) => ({ slope: contrast * (1 + (value || 0)), offset }))

    $: matrix = part?.corners ? getCornerMatrix(part.corners, windowWidth, windowHeight) : ""
    // the window can be see-through
    $: background = mask || matrix || part?.ratio ? "background-color: black;" : ""
</script>

<div class="frame" style={background} bind:clientWidth={windowWidth} bind:clientHeight={windowHeight}>
    <div class="part" style="{mask ? `-webkit-mask-image: ${mask};` : ''}{matrix ? `transform: ${matrix};` : ''}{color ? 'filter: url(#output_color);' : ''}">
        <div class="picture" style={pictureStyle}>
            <slot />
        </div>
    </div>

    {#if blackLevel}
        <div class="black" style="left: {(part?.left?.size || 0) * 100}%;right: {(part?.right?.size || 0) * 100}%;opacity: {blackLevel * 0.2};" />
    {/if}
</div>

{#if color}
    <svg width="0" height="0" style="position: absolute;">
        <filter id="output_color" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
            <feColorMatrix type="saturate" values={String(1 + (color.saturation || 0))} />
            <feComponentTransfer>
                <feFuncR type="linear" slope={channels[0].slope} intercept={channels[0].offset} />
                <feFuncG type="linear" slope={channels[1].slope} intercept={channels[1].offset} />
                <feFuncB type="linear" slope={channels[2].slope} intercept={channels[2].offset} />
            </feComponentTransfer>
        </filter>
    </svg>
{/if}

<style>
    .frame,
    .part {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
    }
    .part {
        transform-origin: 0 0;
    }
    .picture {
        position: absolute;
    }
    .black {
        position: absolute;
        top: 0;
        bottom: 0;
        background-color: white;
        mix-blend-mode: screen;
        pointer-events: none;
    }
</style>
