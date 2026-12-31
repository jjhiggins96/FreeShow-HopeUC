<script lang="ts">
    import { onDestroy } from "svelte"
    import type { OutVisuals } from "../../../../types/Visuals"
    import { encodeFilePath } from "../../helpers/media"
    import { getDrift } from "../../visuals/visualsHelper"

    // Crossfades by fading the new clip in on top of the old one, so it never dips to black

    export let data: OutVisuals | null = null
    /** black is see-through */
    export let isEffect = false

    type Layer = { key: number; data: OutVisuals; ready: boolean; hidden: boolean }
    let layers: Layer[] = []
    let keys = 0
    let fade = 0

    let timeouts: NodeJS.Timeout[] = []
    const later = (callback: () => void, time: number) => timeouts.push(setTimeout(callback, time))
    onDestroy(() => timeouts.forEach(clearTimeout))

    let previousPath = ""
    $: update(data)
    function update(newData: OutVisuals | null) {
        if (newData) fade = newData.fade
        const path = newData?.path || ""
        if (path === previousPath) return
        previousPath = path

        if (!newData) {
            const clearing = layers.map((a) => a.key)
            layers = layers.map((a) => ({ ...a, hidden: true }))
            later(() => (layers = layers.filter((a) => !clearing.includes(a.key))), fade + 100)
            return
        }

        // skip the ones that never got shown
        layers = [...layers.filter((a) => a.ready), { key: ++keys, data: newData, ready: false, hidden: false }]
    }

    function loaded(key: number) {
        const layer = layers.find((a) => a.key === key)
        if (!layer || layer.ready) return

        // the first frame has to be drawn at opacity 0
        later(() => {
            layers = layers.map((a) => (a.key === key ? { ...a, ready: true } : a))
            // everything under it is covered now
            later(() => {
                if (layers.some((a) => a.key === key && !a.hidden)) layers = layers.filter((a) => a.key >= key)
            }, fade + 100)
        }, 30)
    }

    // every screen follows the same clock, so a loop across several screens lines up
    let videos: { [key: number]: HTMLVideoElement | null } = {}
    function sync() {
        layers.forEach(({ key, data }) => {
            const video = videos[key]
            if (!video || video.readyState < 2 || video.seeking) return
            const drift = getDrift(video.currentTime, video.duration, data.startedAt, Date.now())
            if (Math.abs(drift) > 1) {
                video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + drift))
                video.playbackRate = 1
            } else video.playbackRate = Math.abs(drift) > 0.04 ? 1 + Math.max(-0.1, Math.min(0.1, drift / 2)) : 1
        })
    }
    const interval = setInterval(sync, 1000)
    onDestroy(() => clearInterval(interval))

    function start(e: Event, startedAt: number) {
        const video = e.target as HTMLVideoElement
        const drift = getDrift(0, video.duration, startedAt, Date.now())
        // a new clip starts from the beginning
        if (Math.abs(drift) > 1) video.currentTime = drift < 0 ? video.duration + drift : drift
    }

    // frees the decoder right away
    function release(video: HTMLVideoElement) {
        return {
            destroy() {
                video.pause()
                video.removeAttribute("src")
                video.load()
            }
        }
    }
</script>

<div class="visuals" class:covered={data?.covered} class:effect={isEffect} style="transition-duration: {fade}ms;" data-testid={isEffect ? "visuals_effect_layer" : "visuals_layer"}>
    {#each layers as layer (layer.key)}
        <div class="layer" class:visible={layer.ready && !layer.hidden} style="transition-duration: {fade}ms;" data-path={layer.data.path}>
            {#if layer.data.type === "video"}
                <!-- data-animated: keeps the page busy (MainOutput.svelte) -->
                <video use:release bind:this={videos[layer.key]} src={encodeFilePath(layer.data.path)} muted loop autoplay playsinline data-animated on:loadedmetadata={(e) => start(e, layer.data.startedAt)} on:canplay={() => loaded(layer.key)} />
            {:else}
                <img src={encodeFilePath(layer.data.path)} alt="" draggable="false" on:load={() => loaded(layer.key)} />
            {/if}
        </div>
    {/each}
</div>

<style>
    .visuals,
    .layer {
        position: absolute;
        inset: 0;
        pointer-events: none;
        transition: opacity linear;
    }
    .visuals.covered {
        opacity: 0;
    }

    .visuals.effect {
        mix-blend-mode: screen;
    }

    .layer {
        opacity: 0;
    }
    .layer.visible {
        opacity: 1;
    }

    video,
    img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
</style>
