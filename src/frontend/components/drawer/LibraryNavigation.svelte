<script lang="ts">
    import type { DrawerTabIds } from "../../../types/Tabs"
    import { activeDrawerTab } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import DropArea from "../system/DropArea.svelte"
    import DrawerSection from "./DrawerSection.svelte"
    import MediaTabs from "./navigation/MediaTabs.svelte"
    import OverlaysTabs from "./navigation/OverlaysTabs.svelte"
    import ShowsTabs from "./navigation/ShowsTabs.svelte"

    // The "Library" drawer tab: show categories first, and then media & overlays under their own headings

    const sections: { id: DrawerTabIds; name: string; icon: string; component: any }[] = [
        { id: "media", name: "media.images_videos", icon: "media", component: MediaTabs },
        { id: "overlays", name: "tabs.overlays", icon: "overlays", component: OverlaysTabs }
    ].filter((a) => getAccess(a.id).global !== "none") as any
    const showsAccess = getAccess("shows").global !== "none"

    const HEADING_HEIGHT = 30
    let elem: HTMLElement | undefined
    let scrolledTo = ""
    $: if (elem) scrollToSection($activeDrawerTab)
    function scrollToSection(id: string) {
        // only when another one is opened, so the list can be scrolled
        if (id === scrolledTo) return
        scrolledTo = id

        // let the section open first
        setTimeout(() => {
            const index = sections.findIndex((a) => a.id === id)
            const content = elem?.querySelector<HTMLElement>(`[data-testid="library_${id}"] + .categories`)
            if (index > -1 && content) elem!.scrollTop = content.offsetTop - (index + 1) * HEADING_HEIGHT
        })
    }

    function toggle(id: DrawerTabIds) {
        const close = $activeDrawerTab === id && showsAccess
        activeDrawerTab.set(close ? "shows" : id)
        if (close) elem?.scrollTo(0, 0)
    }
</script>

<div class="library" bind:this={elem}>
    {#if showsAccess}
        <div class="categories context #category_shows" data-testid="library_shows">
            <DrawerSection id="shows">
                <DropArea id="navigation" selectChildren>
                    <ShowsTabs />
                </DropArea>
            </DrawerSection>
        </div>
    {/if}

    {#each sections as section, i}
        {@const isOpen = $activeDrawerTab === section.id}

        <!-- always visible, at the top or bottom -->
        <button class="header" class:active={isOpen} style="top: {i * HEADING_HEIGHT}px;bottom: {(sections.length - 1 - i) * HEADING_HEIGHT}px;" data-testid="library_{section.id}" on:click={() => toggle(section.id)}>
            <Icon id={section.icon} size={0.9} white={!isOpen} />
            <p><T id={section.name} /></p>
            <Icon id={isOpen ? "expand" : "next"} size={0.9} white />
        </button>

        {#if isOpen}
            <div class="categories context #category_{section.id}">
                <DrawerSection id={section.id}>
                    <DropArea id="navigation" selectChildren>
                        <svelte:component this={section.component} />
                    </DropArea>
                </DrawerSection>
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
    /* keep the headings at the bottom when there is space */
    .categories:first-child {
        flex-grow: 1;
    }
</style>
