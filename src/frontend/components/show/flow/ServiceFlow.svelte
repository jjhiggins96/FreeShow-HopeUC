<!-- EVERY SECTION & ITEM OF THE OPENED EVENT IN ONE SCROLL -->

<script lang="ts">
    import { onMount, tick } from "svelte"
    import type { ProjectShowRef } from "../../../../types/Projects"
    import { activeProject, activeShow, outputs, projects, shows, showsCache } from "../../../stores"
    import { getActiveOutputs } from "../../helpers/output"
    import { loadShows } from "../../helpers/setShow"
    import Loader from "../../main/Loader.svelte"
    import Center from "../../system/Center.svelte"
    import FlowItem from "./FlowItem.svelte"
    import { flowScroll, isShowItem, openFlowItem } from "./serviceFlow"

    let elem: HTMLElement | undefined

    $: items = getItems($projects[$activeProject || ""]?.shows || [])
    function getItems(projectItems: ProjectShowRef[]) {
        // the same item can be added many times
        const count: { [key: string]: number } = {}
        return projectItems
            .map((item, index) => ({ item, index, key: "" }))
            .filter(({ item }) => item && typeof item === "object")
            .map((a) => {
                count[a.item.id] = (count[a.item.id] || 0) + 1
                return { ...a, key: `${a.item.id}_${count[a.item.id]}` }
            })
    }

    // LOAD SHOWS (again if the cache is cleared)

    let loaded = false
    let requested: string[] = []
    // shows that aren't in the list (yet) would be marked as not found
    $: missing = items.filter(({ item }) => isShowItem(item) && $shows[item.id] && !$showsCache[item.id] && !requested.includes(item.id)).map(({ item }) => item.id)
    $: if (missing.length) load(missing)
    else if (!requested.length) loaded = true

    async function load(ids: string[]) {
        requested = [...requested, ...ids]
        await loadShows([...new Set(ids)])
        loaded = true
        // wait a bit before trying again, if it could not be loaded
        setTimeout(() => (requested = requested.filter((id) => !ids.includes(id))), $showsCache[ids[0]] ? 0 : 5000)
    }

    // SCROLL

    const MARGIN = 5
    const HEADER = 30
    const getItemElem = (index: number) => elem?.querySelector(`[data-flow-index="${index}"]`) as HTMLElement | null

    function scrollTo(target: HTMLElement | null | undefined, offset = 0, instant = false) {
        if (!elem || !target) return

        const distance = target.getBoundingClientRect().top - elem.getBoundingClientRect().top - offset
        // jump if it's far away
        const isFar = Math.abs(distance) > elem.clientHeight * 3
        elem.scrollTo({ top: elem.scrollTop + distance, behavior: (instant || isFar ? "instant" : "smooth") as ScrollBehavior })
    }

    function isVisible(target: HTMLElement | null | undefined) {
        if (!elem || !target?.isConnected) return false
        const area = elem.getBoundingClientRect()
        const rect = target.getBoundingClientRect()
        return rect.bottom > area.top + HEADER && rect.top < area.bottom
    }
    function isFullyVisible(target: HTMLElement) {
        if (!elem) return false
        const area = elem.getBoundingClientRect()
        const rect = target.getBoundingClientRect()
        return rect.top >= area.top + HEADER && rect.bottom <= area.bottom
    }

    // opened from somewhere else (event list, arrow keys...)
    let currentItem = ""
    $: if (loaded && elem) itemOpened($activeShow?.id, $activeShow?.index)
    async function itemOpened(id: string | undefined, index: number | undefined) {
        const newItem = `${id}_${index}`
        if (index === undefined || currentItem === newItem) return

        const isFirst = !currentItem
        currentItem = newItem

        await tick()
        scrollTo(getItemElem(index), 0, isFirst)
    }

    onMount(() => flowScroll.subscribe((a) => a && scrollTo(getItemElem(a.index))) as any)
    onMount(() => () => flowScroll.set(null))

    function open(item: ProjectShowRef, index: number) {
        // don't scroll when pressing on something that is already visible
        currentItem = `${item.id}_${index}`
        openFlowItem(item, index)
    }

    // FOLLOW THE LIVE SLIDE

    // Follow when changing slides with the keyboard/clicker, or if the previous slide was visible.
    // A timer should not scroll away from what someone is looking at.

    let lastKey = 0
    let lastPress = 0
    let liveElem: HTMLElement | null = null

    $: outSlide = $outputs[getActiveOutputs($outputs, false, true, true)[0]]?.out?.slide
    $: liveId = outSlide?.id ? `${outSlide.id}_${outSlide.layout}_${outSlide.projectIndex ?? ""}_${outSlide.index}` : ""
    let previousLiveId: string | null = null
    $: if (loaded && elem && liveId !== previousLiveId) liveChanged()
    async function liveChanged() {
        const isFirst = previousLiveId === null
        previousLiveId = liveId
        const wasVisible = isVisible(liveElem)

        await tick()
        if (!elem || !outSlide?.id) return

        const id = outSlide.id
        const index = outSlide.projectIndex !== undefined && items.some((a) => a.index === outSlide?.projectIndex && a.item.id === id) ? outSlide.projectIndex : items.find((a) => a.item.id === id)?.index
        if (index === undefined) return

        liveElem = getItemElem(index)?.querySelector(".grid > .main.active") || null
        if (!liveElem || isFullyVisible(liveElem)) return

        // the slide was pressed, or the event was just opened on another item
        if (Date.now() - lastPress < 500) return
        if (isFirst ? $activeShow?.index !== index : !wasVisible && Date.now() - lastKey > 500) return

        // keep the previous row visible
        scrollTo(liveElem, HEADER + MARGIN + Math.min(liveElem.offsetHeight, elem.clientHeight * 0.3), isFirst)
    }
</script>

<svelte:window on:keydown|capture={() => (lastKey = Date.now())} />

<div class="flow" data-testid="service_flow" bind:this={elem} role="none" on:mousedown|capture={() => (lastPress = Date.now())} on:click|capture={() => (lastPress = Date.now())}>
    {#if loaded && elem}
        {#each items as { item, index, key } (key)}
            <FlowItem {item} {index} scrollElem={elem} on:open={() => open(item, index)} />
        {/each}
    {:else}
        <Center>
            <Loader />
        </Center>
    {/if}
</div>

<style>
    .flow {
        flex: 1;
        min-height: 0;
        position: relative;
        /* keep the sticky headers below the floating buttons */
        z-index: 0;
        overflow-y: auto;
        overflow-x: hidden;

        /* the last slides should not be behind the buttons */
        padding-bottom: 70px;
    }
</style>
