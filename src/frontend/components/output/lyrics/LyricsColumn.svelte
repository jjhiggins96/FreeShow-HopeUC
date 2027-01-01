<script lang="ts">
    import { onDestroy, onMount, tick } from "svelte"
    import { isBright, type LyricsView } from "./scrollingLyrics"

    // One song as a column. Every size is relative to the screen (cqh/cqw), so it looks the same in the small previews.

    export let view: LyricsView
    export let visible = true
    /** milliseconds */
    export let duration = 500

    /** where the bright words start, from the top: high up, so there's space for what comes next */
    const TOP = 24
    /** the most of the screen the words of one slide can use */
    const MAX_HEIGHT = 62

    let frame: HTMLElement | null = null
    let column: HTMLElement | null = null

    let scale = 1
    let offset = 0
    let placed = false

    $: content = JSON.stringify([view.slides, view.look])
    $: place(content, view.current, view.start, view.end)

    let fittedContent = ""
    async function place(content: string, ..._position: (number | null)[]) {
        await tick()
        if (!frame || !column) return
        const height = frame.getBoundingClientRect().height
        if (!height) return

        // the same size for the whole song, small enough for the longest slide
        if (content !== fittedContent) {
            fittedContent = content
            scale = 1
            await tick()
            if (!frame || !column) return
            const highest = Math.max(...[...column.children].map((a) => a.getBoundingClientRect().height))
            scale = Math.min(1, ((MAX_HEIGHT / 100) * height) / highest)
            await tick()
            if (!frame || !column) return
        }

        const bright = column.querySelector(".bright")
        if (!bright) return
        const top = bright.getBoundingClientRect().top - column.getBoundingClientRect().top
        offset = TOP - (top / height) * 100

        // the first time it starts at the right place
        if (!placed) requestAnimationFrame(() => requestAnimationFrame(() => (placed = true)))
    }

    function refit() {
        fittedContent = ""
        place(content)
    }

    // the output can be hidden or without a size when this is created, and a font can load later
    let observer: ResizeObserver | null = null
    onMount(() => {
        let hadSize = !!frame?.clientHeight
        let ratio = 0
        observer = new ResizeObserver(([{ contentRect }]) => {
            const newRatio = contentRect.height ? contentRect.width / contentRect.height : 0
            if (newRatio && (!hadSize || (ratio && Math.abs(newRatio - ratio) > 0.01))) refit()
            hadSize = !!newRatio
            ratio = newRatio
        })
        if (frame) observer.observe(frame)
        document.fonts?.addEventListener("loadingdone", refit)
    })
    onDestroy(() => {
        observer?.disconnect()
        document.fonts?.removeEventListener("loadingdone", refit)
    })

    $: look = `${view.look.font ? `font-family: ${view.look.font};` : ""}${view.look.color ? `color: ${view.look.color};` : ""}${view.look.transform ? `text-transform: ${view.look.transform};` : ""}`
</script>

<div class="frame" class:visible={visible && placed} class:still={!placed} bind:this={frame} style="--duration: {duration}ms;" data-testid="scrolling_lyrics">
    <div class="column" bind:this={column} style="{look}--scale: {scale};transform: translateY({offset}cqh);">
        {#each view.slides as slide (slide.index)}
            <div class="part">
                {#each slide.lines as line}
                    <p class:bright={isBright(view, slide, line)} class:upcoming={slide.index > view.current} dir="auto">{line.text}</p>
                {/each}
            </div>
        {/each}
    </div>
</div>

<style>
    .frame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        container-type: size;
        pointer-events: none;

        opacity: 0;
        transition: opacity var(--duration) ease;
        mask-image: linear-gradient(to bottom, transparent 2%, black 20%, black 80%, transparent 98%);
    }
    .frame.visible {
        opacity: 1;
    }

    .column {
        position: absolute;
        top: 0;
        inset-inline: 6.5cqw;

        color: white;
        font-family: "CMGSans";
        font-size: calc(min(7.5cqh, 5.8cqw) * var(--scale));
        font-weight: bold;
        line-height: 1.2;
        letter-spacing: -0.01em;
        text-align: start;
        /* readable on top of a bright video */
        text-shadow: 0 0 0.35em rgb(0 0 0 / 0.35);

        transition: transform var(--duration) cubic-bezier(0.3, 0, 0.15, 1);
    }

    .part {
        padding-bottom: 0.3em;
    }

    p {
        margin: 0;
        padding-bottom: 0.18em;
        white-space: normal;
        overflow-wrap: break-word;
        /* no single word on its own line */
        text-wrap: balance;

        opacity: 0.3;
        transition: opacity var(--duration) ease;
    }
    p.upcoming {
        opacity: 0.5;
    }
    p.bright {
        opacity: 1;
    }

    .still .column,
    .still p {
        transition: none;
    }
</style>
