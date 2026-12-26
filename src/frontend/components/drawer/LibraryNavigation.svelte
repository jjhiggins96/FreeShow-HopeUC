<script lang="ts">
    import type { DrawerTabIds } from "../../../types/Tabs"
    import { activeDrawerTab } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import { serviceMode } from "../main/serviceMode"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import DropArea from "../system/DropArea.svelte"
    import DrawerSection from "./DrawerSection.svelte"
    import MediaTabs from "./navigation/MediaTabs.svelte"
    import OverlaysTabs from "./navigation/OverlaysTabs.svelte"
    import ShowsTabs from "./navigation/ShowsTabs.svelte"

    // Shows, media & overlays together in the "Media" drawer tab
    // only the active one is open, so that all the headings are always visible

    const sections: { id: DrawerTabIds; name: string; icon: string; component: any }[] = [
        { id: "shows", name: "tabs.shows", icon: "shows", component: ShowsTabs },
        { id: "media", name: "media.images_videos", icon: "media", component: MediaTabs },
        { id: "overlays", name: "tabs.overlays", icon: "overlays", component: OverlaysTabs }
    ]
</script>

<div class="library" class:serviceMode={$serviceMode}>
    {#each sections as section}
        {#if getAccess(section.id).global !== "none"}
            {@const isOpen = $activeDrawerTab === section.id}

            <button class="header" class:active={isOpen} data-testid="library_{section.id}" on:click={() => activeDrawerTab.set(section.id)}>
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
        {/if}
    {/each}
</div>

<style>
    .library {
        display: flex;
        flex-direction: column;
        flex: 1;
        overflow: hidden;
    }

    .header {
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
        flex: 1;
        overflow-y: auto;
        overflow-x: hidden;
    }
</style>
