<script lang="ts">
    import { onDestroy } from "svelte"
    import { uid } from "uid"
    import type { OutVisualsClip, OutVisualsLayer } from "../../../../types/Visuals"
    import { encodeFilePath } from "../../helpers/media"
    import { getDrift } from "../../visuals/visualsHelper"

    // One layer of the visuals. The clips are mixed with everything under them, so nothing around them
    // can have its own opacity, filter or transform.

    export let layer: OutVisualsLayer
    export let covered = false
    /** milliseconds */
    export let fade = 0
    export let index = 0

    $: data = layer.clip

    // changes with a slider
    const SETTINGS_FADE = 200

    type Item = { key: number; id: string; data: OutVisualsClip; ready: boolean; leaving: boolean }
    let items: Item[] = []
    let keys = 0

    let timeouts: NodeJS.Timeout[] = []
    const later = (callback: () => void, time: number) => timeouts.push(setTimeout(callback, time))
    onDestroy(() => timeouts.forEach(clearTimeout))

    // the slow fade is only for new clips
    let changing = 0
    function change() {
        changing++
        later(() => changing--, fade + 100)
    }

    let wasCovered = false
    $: if (covered !== wasCovered) {
        wasCovered = covered
        change()
    }

    let previousPath = ""
    $: update(data)
    function update(newData: OutVisualsClip | null) {
        const path = newData?.path || ""
        if (path === previousPath) {
            // new settings
            const last = items[items.length - 1]
            if (newData && last && last.data !== newData) items = [...items.slice(0, -1), { ...last, data: newData }]
            return
        }
        previousPath = path

        if (!newData) {
            const clearing = items.map((a) => a.key)
            items = items.map((a) => ({ ...a, leaving: true }))
            change()
            later(() => (items = items.filter((a) => !clearing.includes(a.key))), fade + 100)
            return
        }

        // skip the ones that never got shown
        items = [...items.filter((a) => a.ready), { key: ++keys, id: `tint-${uid()}`, data: newData, ready: false, leaving: false }]
    }

    // a smaller clip shows what's behind it
    const isSolid = ({ data }: Item) => layer.blend === "normal" && layer.opacity === 1 && (data.zoom ?? 1) >= 1 && !data.x && !data.y && !data.rotation

    function loaded(key: number) {
        const item = items.find((a) => a.key === key)
        if (!item || item.ready) return

        // the first frame has to be drawn at opacity 0
        later(() => {
            change()
            // a solid clip fades in on top of the old one, so it never dips to black
            const isCovering = items.some((a) => a.key === key && isSolid(a))
            items = items.map((a) => (a.key === key ? { ...a, ready: true } : { ...a, leaving: a.leaving || !(isCovering && isSolid(a)) }))
            later(() => {
                if (items.some((a) => a.key === key && !a.leaving)) items = items.filter((a) => a.key >= key)
            }, fade + 100)
        }, 30)
    }

    // it's tried again the next time it's started
    function failed(key: number) {
        if (key !== keys) return
        items = items.filter((a) => a.key !== key)
        previousPath = ""
    }

    // LOOK

    let width = 0
    const blurSize = (data: OutVisualsClip) => (data.blur || 0) * width * 0.04

    function getStyle({ id, data, ready, leaving }: Item, { blend, opacity }: OutVisualsLayer, covered: boolean, changing: number, _width: number) {
        const filters: string[] = []
        if (data.tint) filters.push(`url(#${id})`)
        else if (data.hue) filters.push(`hue-rotate(${data.hue}deg)`)
        if ((data.brightness ?? 1) !== 1) filters.push(`brightness(${data.brightness})`)
        if (data.blur) filters.push(`blur(${blurSize(data)}px)`)

        return `opacity: ${ready && !leaving && !covered ? opacity : 0};transition-duration: ${changing ? fade : SETTINGS_FADE}ms;mix-blend-mode: ${blend};filter: ${filters.join(" ") || "none"};`
    }

    function getTransform(data: OutVisualsClip, width: number) {
        // the edges of a blurred clip are see-through
        const scale = (data.zoom || 1) * (width ? 1 + (blurSize(data) * 5) / width : 1)
        const parts: string[] = []
        if (data.x || data.y) parts.push(`translate(${(data.x || 0) * 100}%, ${(data.y || 0) * 100}%)`)
        if (data.rotation) parts.push(`rotate(${data.rotation}deg)`)
        if (scale !== 1 || data.mirror) parts.push(`scale(${data.mirror ? -scale : scale}, ${scale})`)
        return parts.length ? `transform: ${parts.join(" ")};` : ""
    }

    /** every color becomes a shade of this one */
    function getTintMatrix(color: string) {
        const row = (start: number) => {
            const value = parseInt(color.slice(start, start + 2), 16) / 255
            // white keeps the brightness, and the others get a bit more
            const amount = value * (color === "#ffffff" ? 1 : 1.4)
            return `${0.2126 * amount} ${0.7152 * amount} ${0.0722 * amount} 0 0`
        }
        return `${row(1)} ${row(3)} ${row(5)} 0 0 0 1 0`
    }

    // every screen follows the same clock, so a loop across several screens lines up
    let videos: { [key: number]: HTMLVideoElement | null } = {}
    function sync() {
        items.forEach(({ key, data }) => {
            const video = videos[key]
            if (!video || video.readyState < 2 || video.seeking) return
            const speed = data.speed || 1
            const drift = getDrift(video.currentTime, video.duration, data.startedAt, Date.now(), speed)
            if (Math.abs(drift) > 1) {
                video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + drift))
                video.playbackRate = speed
            } else video.playbackRate = Math.abs(drift) > 0.04 ? speed * (1 + Math.max(-0.1, Math.min(0.1, drift / 2))) : speed
        })
    }
    const interval = setInterval(sync, 1000)
    onDestroy(() => clearInterval(interval))

    // right away when the speed is changed
    $: speed = data?.speed || 1
    $: if (speed) sync()

    function start(e: Event, { startedAt, speed = 1 }: OutVisualsClip) {
        const video = e.target as HTMLVideoElement
        const drift = getDrift(0, video.duration, startedAt, Date.now(), speed)
        video.playbackRate = speed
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

<div class="visuals" bind:clientWidth={width} data-testid="visuals_layer_{index + 1}">
    {#each items as item (item.key)}
        {#if item.data.tint}
            <svg width="0" height="0"><filter id={item.id} color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values={getTintMatrix(item.data.tint)} /></filter></svg>
        {/if}
        <div class="clip" style={getStyle(item, layer, covered, changing, width)} data-path={item.data.path}>
            {#if item.data.type === "video"}
                <!-- data-animated: keeps the page busy (MainOutput.svelte) -->
                <video use:release bind:this={videos[item.key]} src={encodeFilePath(item.data.path)} style={getTransform(item.data, width)} muted loop autoplay playsinline data-animated on:loadedmetadata={(e) => start(e, item.data)} on:canplay={() => loaded(item.key)} on:error={() => failed(item.key)} />
            {:else}
                <img src={encodeFilePath(item.data.path)} style={getTransform(item.data, width)} alt="" draggable="false" on:load={() => loaded(item.key)} on:error={() => failed(item.key)} />
            {/if}
        </div>
    {/each}
</div>

<style>
    .visuals,
    .clip {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }
    .clip {
        overflow: hidden;
        transition: opacity linear;
    }
    svg {
        position: absolute;
    }

    video,
    img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
</style>
