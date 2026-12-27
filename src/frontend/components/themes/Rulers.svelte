<script lang="ts">
    import { onDestroy, onMount } from "svelte"

    // Rulers along the slide in the editor, in slide pixels

    /** has the slide inside, and might be scrolled. The rulers are along the top & left of the parent */
    export let area: HTMLElement | undefined
    /** screen pixels for each slide pixel */
    export let ratio = 1

    const SIZE = 18
    const STEPS = [10, 20, 50, 100, 200, 500, 1000]

    let width = 0
    let height = 0
    let origin = { x: 0, y: 0 }

    // zooming, scrolling & resizing all move the slide
    let elem: HTMLElement | undefined
    let frame = 0
    function update() {
        const slide = area?.querySelector(".slide")?.getBoundingClientRect()
        const rect = elem?.getBoundingClientRect()
        if (slide && rect) {
            const x = slide.left - rect.left
            const y = slide.top - rect.top
            if (Math.abs(x - origin.x) > 0.5 || Math.abs(y - origin.y) > 0.5) origin = { x, y }
            if (width !== rect.width) width = rect.width
            if (height !== rect.height) height = rect.height
        }
        frame = requestAnimationFrame(update)
    }
    onMount(update)
    onDestroy(() => cancelAnimationFrame(frame))

    // at least 60 px between the numbers
    $: step = STEPS.find((a) => a * ratio >= 60) || 1000
    $: horizontal = getMarks(width, origin.x, ratio, step)
    $: vertical = getMarks(height, origin.y, ratio, step)
    function getMarks(length: number, start: number, scale: number, big: number) {
        if (!length || scale < 0.01) return []
        const small = big / 5
        const marks: { value: number; position: number; big: boolean }[] = []
        for (let i = Math.ceil(-start / scale / small); start + i * small * scale < length; i++) {
            marks.push({ value: i * small, position: start + i * small * scale, big: i % 5 === 0 })
        }
        return marks
    }
</script>

<div class="rulers" bind:this={elem} aria-hidden="true" data-testid="rulers">
    <svg class="horizontal" {width} height={SIZE}>
        {#each horizontal as mark (mark.value)}
            <line x1={mark.position} x2={mark.position} y1={mark.big ? 0 : SIZE - 5} y2={SIZE} />
            {#if mark.big}<text x={mark.position + 3} y={10}>{mark.value}</text>{/if}
        {/each}
    </svg>
    <svg class="vertical" width={SIZE} {height}>
        {#each vertical as mark (mark.value)}
            <line y1={mark.position} y2={mark.position} x1={mark.big ? 0 : SIZE - 5} x2={SIZE} />
            {#if mark.big}<text transform="translate(10 {mark.position - 3}) rotate(-90)">{mark.value}</text>{/if}
        {/each}
    </svg>
    <div class="corner" style="width: {SIZE}px;height: {SIZE}px;" />
</div>

<style>
    .rulers {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
        z-index: 5;
    }
    svg,
    .corner {
        position: absolute;
        top: 0;
        left: 0;
        background-color: var(--primary-darkest);
    }
    line {
        stroke: var(--text);
        opacity: 0.4;
    }
    text {
        fill: var(--text);
        font-size: 9px;
        opacity: 0.7;
    }
</style>
