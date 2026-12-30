<script lang="ts">
    import { outLocked, outputs, overlayCategories, overlays, styles } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortByName } from "../../helpers/array"
    import { findMatchingOut, getResolution } from "../../helpers/output"
    import { toggleOverlay } from "../../helpers/overlays"
    import T from "../../helpers/T.svelte"
    import Textbox from "../../slide/Textbox.svelte"
    import Zoomed from "../../slide/Zoomed.svelte"

    // Put overlays on the screens, or take them off

    const access = getAccess("overlays")

    $: resolution = getResolution(null, { $outputs, $styles })
    $: list = sortByName(keysToID($overlays).filter((a) => access[a.category || ""] !== "none" && !$overlayCategories[a.category || ""]?.isArchive))

    function click(e: MouseEvent, id: string) {
        // space and the arrow keys should still change the slide after a click
        if (e.detail) (e.currentTarget as HTMLElement).blur()

        toggleOverlay(id)
    }
</script>

{#if list.length}
    <div class="overlays" data-testid="overlay_tool">
        {#each list as overlay (overlay.id)}
            {@const isActive = findMatchingOut(overlay.id, $outputs) !== null}

            <button class="overlay" class:active={isActive} aria-pressed={isActive} disabled={$outLocked} data-title={overlay.name} on:click={(e) => click(e, overlay.id)}>
                <Zoomed {resolution} style="width: 100%;" background={overlay.items?.length ? "var(--primary);" : overlay.color || "var(--primary);"} checkered={!!overlay.items?.length}>
                    {#each overlay.items || [] as item}
                        <Textbox {item} ref={{ type: "overlay", id: overlay.id }} preview miniPreview />
                    {/each}
                </Zoomed>
                <p>{overlay.name || "—"}</p>
            </button>
        {/each}
    </div>
{:else}
    <p class="empty"><T id="empty.general" /></p>
{/if}

<style>
    .overlays {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        padding: 7px;
    }

    .overlay {
        display: flex;
        flex-direction: column;
        min-width: 0;
        padding: 0;
        overflow: hidden;

        font: inherit;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        cursor: pointer;
    }
    .overlay:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .overlay:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .overlay.active {
        outline: 2px solid var(--secondary);
        outline-offset: 0;
    }

    .overlay p {
        width: 100%;
        padding: 4px 6px;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;

        font-size: 0.8em;
        font-weight: bold;
        text-align: center;
    }

    .empty {
        padding: 15px;
        text-align: center;
        opacity: 0.7;
    }
</style>
