<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import { writable } from "svelte/store"
    import type { ProjectShowRef } from "../../../../types/Projects"
    import { activeShow, categories, outLocked, overlays, playerVideos, selected, shows, showsCache } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Capture from "../../drawer/live/Capture.svelte"
    import NdiStream from "../../drawer/live/NDIStream.svelte"
    import Icon from "../../helpers/Icon.svelte"
    import { getFileName, removeExtension } from "../../helpers/media"
    import { setOutput } from "../../helpers/output"
    import { deselect } from "../../helpers/select"
    import T from "../../helpers/T.svelte"
    import HoverButton from "../../inputs/HoverButton.svelte"
    import Camera from "../../output/Camera.svelte"
    import Center from "../../system/Center.svelte"
    import AudioPreview from "../AudioPreview.svelte"
    import EffectPreview from "../effect/EffectPreview.svelte"
    import FolderShow from "../folder/FolderShow.svelte"
    import MediaPreview from "../media/MediaPreview.svelte"
    import OverlayPreview from "../overlay/OverlayPreview.svelte"
    import PdfPreview from "../pdf/PdfPreview.svelte"
    import ProjectShowPlaceholder from "../placeholder/ProjectShowPlaceholder.svelte"
    import PowerPointPreview from "../ppt/PowerPointPreview.svelte"
    import ShowHeader from "../ShowHeader.svelte"
    import Slides from "../Slides.svelte"
    import FlowSection from "./FlowSection.svelte"
    import { setFlowItem } from "./serviceFlow"

    export let item: ProjectShowRef
    export let index: number
    export let scrollElem: HTMLElement | undefined

    $: type = item.type || "show"
    $: show = { ...item, index }

    const active = writable(false)
    setFlowItem(active)
    $: isActive = $activeShow?.index === index && $activeShow?.id === item.id
    $: active.set(isActive)

    // the arrangement chosen in this event, the opened one can be changed at any time
    $: currentShow = type === "show" ? $showsCache[item.id] : null
    $: activeLayout = currentShow?.settings?.activeLayout || ""
    $: layout = !isActive && item.layout && currentShow?.layouts?.[item.layout] ? item.layout : activeLayout

    // same as ShowButton.svelte
    $: name = type === "overlay" ? $overlays[item.id]?.name : type === "player" ? $playerVideos[item.id]?.name || item.data?.name : item.name
    $: icon = type === "audio" ? "music" : type === "overlay" ? "overlays" : type === "effect" ? "effects" : type === "player" && $playerVideos[item.id]?.type === "website" ? "web" : type
    $: categoryIcon = $categories[currentShow?.category || ""]?.icon || ""

    // only load what is close to the visible area, the placeholders have the same size
    let elem: HTMLElement | undefined
    let isNear = false
    onMount(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((a) => a.isIntersecting)) return
                isNear = true
                observer.disconnect()
            },
            { root: scrollElem, rootMargin: "800px 0px" }
        )
        if (elem) observer.observe(elem)

        return () => observer.disconnect()
    })

    const dispatch = createEventDispatcher()
    function open() {
        if (!isActive) dispatch("open")
    }

    // menus, buttons & dropped files are always for the opened item
    function drop(e: DragEvent) {
        if (isActive) return

        // slides are moved by their position in the opened show, so they can't be moved into another one here
        if ($selected.id === "slide" || $selected.id === "group") {
            e.preventDefault()
            e.stopPropagation()
            deselect()
            return
        }

        open()
    }

    function play() {
        if (!$outLocked) setOutput("background", { id: item.id, type: item.type as any })
    }
</script>

<div class="flowItem" class:isActive data-flow-index={index} data-type={type} role="none" bind:this={elem} on:mousedown|capture={open} on:drop|capture={drop}>
    {#if type === "section"}
        <FlowSection section={show} {isActive} />
    {:else if type === "show"}
        {#if currentShow}
            <div class="header">
                <ShowHeader showId={item.id} projectIndex={index} {layout} showOptions={isActive} hideOptions={!currentShow.layouts?.[layout]?.slides?.length} />
            </div>
            <Slides showId={item.id} {layout} projectIndex={index} paused={!isNear} inFlow />
        {:else}
            <div class="header name">
                <Icon id={categoryIcon || "slide"} custom={!!categoryIcon} white right />
                <p>{$shows[item.id]?.name || item.name || translateText("main.unnamed")}</p>
            </div>
            <div class="content small">
                <Center faded>
                    {#if !$shows[item.id]}<T id="error.no_show" />{/if}
                </Center>
            </div>
        {/if}
    {:else}
        <div class="header name">
            <Icon id={icon} white right />
            <p>{name || (item.id ? removeExtension(getFileName(item.id)) : "") || translateText("main.unnamed")}</p>
        </div>

        <!-- the size does not change when opened, so nothing moves when pressing it -->
        <div class="content {type}" class:auto={type === "pdf" || type === "folder"} class:small={type === "audio" || type === "show_placeholder"}>
            {#if !isNear}
                <!-- not loaded yet -->
            {:else if type === "video" || type === "image" || type === "player"}
                <MediaPreview projectShow={show} />
            {:else if type === "audio"}
                <AudioPreview active={show} />
            {:else if type === "overlay"}
                <OverlayPreview {show} />
            {:else if type === "effect"}
                <EffectPreview {show} />
            {:else if type === "pdf"}
                <PdfPreview {show} {index} />
            {:else if type === "folder"}
                <FolderShow path={item.id} {index} />
            {:else if type === "ppt"}
                <!-- DEPRECATED -->
                <PowerPointPreview {show} />
            {:else if type === "camera" || type === "screen" || type === "ndi"}
                <!-- don't turn on a camera before it's opened -->
                <HoverButton icon="play" size={10} on:click={play}>
                    {#if isActive}
                        {#if type === "camera"}
                            <Camera id={item.id} groupId={item.data?.groupId} class="media" preview />
                        {:else if type === "screen"}
                            <Capture screen={{ id: item.id, name: item.name || "" }} streams={[]} background />
                        {:else}
                            <NdiStream screen={{ id: item.id, name: item.name || "" }} background />
                        {/if}
                    {/if}
                </HoverButton>
            {:else if type === "show_placeholder"}
                <ProjectShowPlaceholder />
            {:else}
                <Center faded>{type}</Center>
            {/if}
        </div>
    {/if}
</div>

<style>
    .flowItem {
        position: relative;
        display: flex;
        flex-direction: column;
        /* margin would show the slides behind the sticky headers */
        padding-bottom: 12px;
    }
    .flowItem[data-type="section"] {
        padding-bottom: 0;
    }

    /* always show what is currently visible */
    .header {
        position: sticky;
        top: 0;
        z-index: 200;
        flex-shrink: 0;
    }
    /* the drop-down can be on top of the next items */
    .isActive .header {
        z-index: 201;
    }

    .name {
        height: 30px;
        padding: 0.2em 0.8em;
        font-size: 0.9em;
        font-weight: 600;

        display: flex;
        align-items: center;

        backdrop-filter: blur(10px);
        background-color: rgb(0 0 10 / 0.3);
        border-bottom-left-radius: 10px;
        border-bottom-right-radius: 10px;
    }

    .isActive .header::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        width: 3px;
        height: 100%;
        background-color: var(--secondary);
        z-index: 201;
    }

    .content {
        position: relative;
        height: 280px;
        display: flex;
        flex-direction: column;
    }
    .content.small {
        height: 80px;
    }
    .content.auto {
        height: auto;
        min-height: 200px;
    }
    /* the floating buttons should not be on top of the pages */
    .isActive .content.auto {
        padding-bottom: 60px;
    }
</style>
