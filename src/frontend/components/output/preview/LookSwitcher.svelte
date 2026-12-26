<script lang="ts">
    import { outputs, special } from "../../../stores"
    import { keysToID, sortByName } from "../../helpers/array"
    import { DEFAULT_LOOK } from "../../helpers/looks"
    import { activeLook, looks, setLook } from "../../helpers/looksStore"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { serviceMode } from "../../main/serviceMode"
    import { openSettings } from "../../settings/openSettings"

    /** the screens are shown above */
    export let screens = true

    $: looksList = sortByName(keysToID($looks))
    $: shownScreens = Object.values($outputs).filter((a) => a.enabled && !a.hideFromPreview).length

    // all screens down the side, or one large screen
    $: single = !!$special.outputPreviewSingle
    const setSingle = (value: boolean) => special.update((a) => ({ ...a, outputPreviewSingle: value }))
</script>

{#if looksList.length || shownScreens > 1}
    <div class="lookSwitcher" data-testid="look_switcher">
        <div class="looks">
            {#if looksList.length}
                <button class:active={$activeLook === DEFAULT_LOOK} aria-pressed={$activeLook === DEFAULT_LOOK} on:click={() => setLook(DEFAULT_LOOK)}><T id="looks.default" /></button>
                {#each looksList as look (look.id)}
                    <button class:active={$activeLook === look.id} aria-pressed={$activeLook === look.id} on:click={() => setLook(look.id)}>{look.name}</button>
                {/each}
            {:else if !$serviceMode}
                <button on:click={() => openSettings("looks")}>+ <T id="looks.new" /></button>
            {/if}
        </div>

        {#if screens && shownScreens > 1}
            <MaterialButton icon="list" style="padding: 6px;" title="looks.all_screens" isActive={!single} on:click={() => setSingle(false)} />
            <MaterialButton icon="display_settings" style="padding: 6px;" title="looks.one_screen" isActive={single} on:click={() => setSingle(true)} />
        {/if}
        {#if !$serviceMode}
            <MaterialButton icon="edit" style="padding: 6px;" title="looks.edit" on:click={() => openSettings("looks")} />
        {/if}
    </div>
{/if}

<style>
    .lookSwitcher {
        display: flex;
        align-items: flex-start;
        margin: 5px 5px 0;
    }

    .looks {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }

    .looks button {
        max-width: 100%;
        padding: 5px 10px;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        cursor: pointer;
    }
    .looks button:hover {
        background-color: var(--hover);
    }
    .looks button.active {
        color: var(--secondary-text);
        background-color: var(--secondary);
        border-color: var(--secondary);
    }
</style>
