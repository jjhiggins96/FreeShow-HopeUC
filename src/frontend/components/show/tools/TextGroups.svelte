<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { fullColors, groups } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { isGroupHidden } from "../../../utils/profile"
    import { sortByName } from "../../helpers/array"
    import { hexToRgb } from "../../helpers/color"
    import T from "../../helpers/T.svelte"

    export let disabled = false

    const dispatch = createEventDispatcher<{ add: string }>()

    $: sortedGroups = sortByName(
        Object.entries($groups)
            .filter(([id]) => !isGroupHidden(id))
            .map(([id, group]) => ({ id, name: group.default ? translateText(`groups.${group.name}`) : group.name, color: group.color || "" })),
        "name"
    )

    function textColor(color: string) {
        const rgb = hexToRgb(color)
        const isBlack = rgb.r < 30 && rgb.g < 30 && rgb.b < 30
        return $fullColors || !color || isBlack ? "" : `color: ${color};`
    }
</script>

{#if sortedGroups.length}
    <div class="textGroups" data-testid="text_groups">
        <p><T id="groups.text_tip" /></p>

        <div class="list">
            {#each sortedGroups as group (group.id)}
                <!-- mousedown would move the text cursor out of the text -->
                <button type="button" {disabled} style="border-bottom: 2px solid {group.color || 'transparent'};{textColor(group.color)}" on:mousedown|preventDefault on:click={() => dispatch("add", group.name)}>
                    {group.name}
                </button>
            {/each}
        </div>
    </div>
{/if}

<style>
    .textGroups {
        flex-shrink: 0;
        padding: 8px 10px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }

    p {
        margin-bottom: 6px;
        font-size: 0.85em;
        opacity: 0.8;
    }

    .list {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;

        max-height: 92px;
        overflow-y: auto;
    }

    button {
        height: 28px;
        min-width: 80px;
        padding: 0 12px;

        border: none;
        background-color: var(--primary-darker);
        color: var(--text);

        font-family: inherit;
        font-size: 0.85em;
        font-weight: 600;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        filter: brightness(1.2);
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
</style>
