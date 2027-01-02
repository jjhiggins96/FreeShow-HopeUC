<script lang="ts">
    import type { DrawerTabIds } from "../../../types/Tabs"
    import { activeDrawerTab, drawerTabsData, mediaFolders } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { setDrawerTabData } from "../helpers/historyHelpers"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import DropArea from "../system/DropArea.svelte"
    import DrawerSection from "./DrawerSection.svelte"
    import { MEDIA_BIN_ID } from "./media/mediaBin"
    import BackgroundsTabs from "./navigation/BackgroundsTabs.svelte"
    import MediaTabs from "./navigation/MediaTabs.svelte"
    import OverlaysTabs from "./navigation/OverlaysTabs.svelte"
    import ShowsTabs from "./navigation/ShowsTabs.svelte"

    // The "Library" drawer tab, with one heading open at a time:
    // Media = show categories, backgrounds (the media bin), and all images & videos
    // Inputs = the sub tabs of the "media" drawer page that aren't files (cameras, screens, online)

    type HeadingId = "media" | "inputs" | "overlays"

    const hasAccess = (id: DrawerTabIds) => getAccess(id).global !== "none"
    const showsAccess = hasAccess("shows")
    const mediaAccess = hasAccess("media")
    const headings: { id: HeadingId; name: string; icon: string }[] = [...(showsAccess || mediaAccess ? [{ id: "media" as const, name: "tabs.media", icon: "media" }] : []), ...(mediaAccess ? [{ id: "inputs" as const, name: "emitters.inputs", icon: "input" }] : []), ...(hasAccess("overlays") ? [{ id: "overlays" as const, name: "tabs.overlays", icon: "overlays" }] : [])]

    $: mediaTab = $drawerTabsData.media?.activeSubTab || ""
    $: isFiles = [MEDIA_BIN_ID, "all", "favourites"].includes(mediaTab) || !!$mediaFolders[mediaTab]
    // nothing was opened before
    $: if ($activeDrawerTab === "media" && !mediaTab) setDrawerTabData("media", MEDIA_BIN_ID)

    let active: HeadingId = "media"
    $: active = $activeDrawerTab === "overlays" ? "overlays" : $activeDrawerTab === "media" && mediaTab && !isFiles ? "inputs" : "media"

    let isClosed = false
    $: if (active) isClosed = false
    $: open = isClosed ? "" : active

    const HEADING_HEIGHT = 30
    let elem: HTMLElement | undefined
    let scrolledTo = ""
    $: if (elem) scrollTo(active === "media" && $activeDrawerTab === "media" ? "backgrounds" : active)
    function scrollTo(id: string) {
        // only when another one is opened, so the list can be scrolled
        if (id === scrolledTo) return
        const wasInMedia = ["backgrounds", "media"].includes(scrolledTo)
        scrolledTo = id
        // clicked in the list that is already open
        if (id === "media" && wasInMedia) return

        // let the heading open first
        setTimeout(() => {
            const content = elem?.querySelector<HTMLElement>(`[data-testid="library_${id === "backgrounds" ? id : `${id}_list`}"]`)
            if (!content || !elem) return

            const index = headings.findIndex((a) => a.id === active)
            const top = content.offsetTop - (index + 1) * HEADING_HEIGHT
            const isVisible = id === "backgrounds" && top >= elem.scrollTop && content.offsetTop + 40 <= elem.scrollTop + elem.clientHeight - (headings.length - 1 - index) * HEADING_HEIGHT
            if (!isVisible) elem.scrollTop = top
        })
    }

    function toggle(id: HeadingId) {
        if (active === id) {
            isClosed = !isClosed
            return
        }

        if (id === "inputs") setDrawerTabData("media", "inputs")
        else if (id === "media" && !showsAccess) setDrawerTabData("media", MEDIA_BIN_ID)
        activeDrawerTab.set(id === "inputs" ? "media" : id === "media" && showsAccess ? "shows" : id)
    }
</script>

<div class="library" bind:this={elem}>
    {#each headings as heading, i (heading.id)}
        {@const isOpen = open === heading.id}

        <!-- always visible, at the top or bottom -->
        <button class="header" class:active={isOpen} aria-expanded={isOpen} style="top: {i * HEADING_HEIGHT}px;bottom: {(headings.length - 1 - i) * HEADING_HEIGHT}px;" data-testid="library_{heading.id}" on:click={() => toggle(heading.id)}>
            <Icon id={heading.icon} size={0.9} white={!isOpen} />
            <p><T id={heading.name} /></p>
            <Icon id={isOpen ? "expand" : "next"} size={0.9} white />
        </button>

        {#if isOpen}
            <div data-testid="library_{heading.id}_list">
                {#if heading.id === "media" && showsAccess}
                    <div class="categories context #category_shows" data-testid="library_shows">
                        <DrawerSection id="shows">
                            <DropArea id="navigation" selectChildren>
                                <ShowsTabs />
                            </DropArea>
                        </DrawerSection>
                    </div>
                {/if}
                {#if heading.id === "media" && mediaAccess}
                    <BackgroundsTabs />
                {/if}
                {#if heading.id !== "overlays" && mediaAccess}
                    <div class="categories">
                        <DrawerSection id="media">
                            <DropArea id="navigation" selectChildren>
                                <MediaTabs group={heading.id} />
                            </DropArea>
                        </DrawerSection>
                    </div>
                {/if}
                {#if heading.id === "overlays"}
                    <div class="categories context #category_overlays">
                        <DrawerSection id="overlays">
                            <DropArea id="navigation" selectChildren>
                                <OverlaysTabs />
                            </DropArea>
                        </DrawerSection>
                    </div>
                {/if}
            </div>
        {/if}
    {/each}
</div>

<style>
    .library {
        display: flex;
        flex-direction: column;
        position: relative;
        flex: 1;
        overflow-y: auto;
        overflow-x: hidden;
    }

    .header {
        position: sticky;
        z-index: 2;
        height: 30px;
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        padding: 6px 10px;

        background-color: var(--primary-darkest);
        color: var(--text);
        border: none;
        border-bottom: 1px solid var(--primary-lighter);

        font-family: inherit;
        font-size: 0.9em;
        font-weight: 600;
        cursor: pointer;
    }
    .header:hover {
        filter: brightness(1.2);
    }
    .header p {
        flex: 1;
        text-align: start;
    }

    .categories {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
    }
</style>
