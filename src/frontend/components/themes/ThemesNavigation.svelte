<script lang="ts">
    import { activeStyle, activeTriggerFunction, drawerTabsData, labelsDisabled, outputs, styles } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import DropArea from "../system/DropArea.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import TemplatesTabs from "../drawer/navigation/TemplatesTabs.svelte"
    import { keysToID, sortByName } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import HiddenInput from "../inputs/HiddenInput.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { createScreenTheme, editingScreenTheme, getScreensWithTheme, openScreenTheme, screenThemesHidden, updateScreenTheme } from "./openThemes"

    $: screenThemes = sortByName(keysToID($styles))

    // from quick search
    $: if ($activeTriggerFunction === "create_style") createScreenTheme()

    // choosing a category goes back to the list
    let edit: any
</script>

<div class="themes">
    {#if !$screenThemesHidden}
        <div class="screenThemes" data-testid="screen_themes_list">
            <div class="title"><T id="theming.screen_themes" /></div>

            {#each screenThemes as theme (theme.id)}
                {@const screens = getScreensWithTheme(theme.id, $outputs)}
                <SelectElem id="style" data={{ id: theme.id }} fill>
                    <button class="theme context #style" class:active={$editingScreenTheme && $activeStyle === theme.id} on:click={() => openScreenTheme(theme.id)}>
                        <Icon id="styles" size={0.9} white={!screens.length} />
                        <HiddenInput value={theme.name} id="style_{theme.id}" on:edit={(e) => updateScreenTheme(theme.id, "name", e.detail.value)} bind:edit />
                        {#if screens.length}<span class="screens" title={screens.join(", ")}>{screens.join(", ")}</span>{/if}
                    </button>
                </SelectElem>
            {/each}

            <div style="padding: 8px;">
                <MaterialButton style="width: 100%;" title="new.style" variant="outlined" on:click={(e) => createScreenTheme(e.detail.ctrl)} small>
                    <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
                    {#if !$labelsDisabled}<T id="new.style" />{/if}
                </MaterialButton>
            </div>
        </div>
    {/if}

    {#if getAccess("templates").global !== "none"}
        <div class="categories context #category_templates" class:inactive={$editingScreenTheme} data-testid="slide_themes_list" role="none" on:click={(e) => (e.target?.closest?.("button") && $drawerTabsData.templates ? editingScreenTheme.set(false) : null)}>
            <DropArea id="navigation" selectChildren>
                <div class="title"><T id="theming.slide_themes" /></div>
                <TemplatesTabs />
            </DropArea>
        </div>
    {/if}
</div>

<style>
    .themes {
        display: flex;
        flex-direction: column;
        flex: 1;
        overflow-x: hidden;
        overflow-y: auto;
    }

    .screenThemes {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
    }

    .categories {
        display: flex;
        flex-direction: column;
        flex: 1 0 auto;
    }

    .title {
        padding: 8px 14px;
        font-weight: 600;
        font-size: 0.9em;
        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
    }

    .theme {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 6px 14px;

        font: inherit;
        color: var(--text);
        text-align: start;
        background-color: transparent;
        border: none;
        cursor: pointer;
    }
    .theme:hover {
        background-color: var(--hover);
    }
    .theme.active {
        background-color: var(--focus);
    }

    .screens {
        margin-inline-start: auto;
        max-width: 45%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.75em;
        opacity: 0.6;
    }
</style>
