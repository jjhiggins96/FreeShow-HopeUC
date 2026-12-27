<script lang="ts">
    import { activeStyle, dictionary, drawerTabsData, outputs, styles, templateCategories } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import Card from "../drawer/Card.svelte"
    import Templates from "../drawer/pages/Templates.svelte"
    import { keysToID, sortByName } from "../helpers/array"
    import { getResolution } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import { getFolderPath } from "../helpers/themeFolders"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Styles from "../settings/tabs/Styles.svelte"
    import StylesButtons from "../settings/tabs/StylesButtons.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { createScreenTheme, editingScreenTheme, getScreensWithTheme, openScreenTheme, screenThemesHidden } from "./openThemes"
    import ScreenThemePreview from "./ScreenThemePreview.svelte"

    // deleted
    $: if ($editingScreenTheme && !$styles[$activeStyle]) editingScreenTheme.set(false)

    $: category = $drawerTabsData.templates?.activeSubTab || "all"
    $: categoryNames = $templateCategories[category] ? getFolderPath($templateCategories, category).map((id) => $templateCategories[id].name || "main.unnamed") : category === "unlabeled" ? ["category.unlabeled"] : []

    let searchValue = ""
    $: search = searchValue.trim().toLowerCase()
    $: screenThemes = sortByName(keysToID($styles)).filter((a) => search.length < 2 || a.name.toLowerCase().includes(search))
    $: showScreenThemes = !$screenThemesHidden && category === "all"

    const resolutionOf = (styleId: string, _updater: any) => getResolution(null, null, false, "", styleId)
</script>

{#if $editingScreenTheme && $styles[$activeStyle]}
    {@const resolution = resolutionOf($activeStyle, $styles)}

    <div class="page editing" data-testid="screen_theme">
        <div class="header">
            <MaterialButton icon="back" title="theming.all" on:click={() => editingScreenTheme.set(false)} />
            <h2>{$styles[$activeStyle].name || translateText("main.unnamed", $dictionary)}</h2>
            <StylesButtons />
        </div>
        <div class="scroll">
            <div class="preview">
                {#key $activeStyle}
                    <ScreenThemePreview styleId={$activeStyle} style={$styles[$activeStyle]} {resolution} />
                {/key}
            </div>
            {#key $activeStyle}
                <Styles />
            {/key}
        </div>
    </div>
{:else}
    <div class="page" data-testid="themes_page">
        <div class="header">
            <h2><T id="menu.themes" /></h2>
            <input class="search edit" type="text" placeholder={translateText("main.search...", $dictionary)} bind:value={searchValue} />
        </div>

        <div class="list">
            {#if showScreenThemes && (screenThemes.length || !searchValue)}
                <h3><T id="theming.screen_themes" /></h3>
                <p class="tip"><T id="theming.screen_themes_tip" /></p>
                <div class="grid" data-testid="screen_themes">
                    {#each screenThemes as theme (theme.id)}
                        {@const resolution = resolutionOf(theme.id, $styles)}
                        {@const screens = getScreensWithTheme(theme.id, $outputs)}
                        <SelectElem id="style" data={{ id: theme.id }} class="context #style" fill>
                            <Card width={100} label={theme.name} title={screens.join(", ")} icon={screens.length ? "check" : null} {resolution} on:click={() => openScreenTheme(theme.id)}>
                                <ScreenThemePreview styleId={theme.id} style={theme} {resolution} />
                            </Card>
                        </SelectElem>
                    {:else}
                        <MaterialButton variant="outlined" icon="add" on:click={() => createScreenTheme()}><T id="new.style" /></MaterialButton>
                    {/each}
                </div>
            {/if}

            {#if getAccess("templates").global !== "none"}
                <h3>
                    <T id="theming.slide_themes" />{#if categoryNames.length}: {categoryNames.map((name) => translateText(name, $dictionary)).join(" › ")}{/if}
                </h3>
                <p class="tip"><T id="theming.slide_themes_tip" /></p>
                <Templates active={category} {searchValue} />
            {/if}
        </div>
    </div>
{/if}

<style>
    .page {
        display: flex;
        flex-direction: column;
        position: relative;
        height: 100%;
    }

    .header {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 50px;
        padding: 8px 15px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    h2 {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--text);
        font-size: 1.4em;
    }

    .search {
        width: 220px;
        padding: 8px 10px;
        font: inherit;
        color: var(--text);
        background-color: rgb(0 0 0 / 0.2);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .search:focus {
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }

    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
    }
    h3 {
        padding: 14px 10px 2px;
        color: var(--text);
    }
    .tip {
        padding: 0 10px 4px;
        font-size: 0.85em;
        white-space: normal;
        opacity: 0.7;
    }

    .grid {
        display: flex;
        flex-wrap: wrap;
        padding: 5px;
    }
    .grid :global(.selectElem) {
        width: 25%;
        outline-offset: -3px;
    }

    .scroll {
        flex: 1;
        overflow-y: auto;
        padding: 20px max(20px, 8%);
    }
    .preview {
        display: flex;
        justify-content: center;
        width: 50%;
        max-width: 420px;
        margin: 0 auto 20px;
    }
</style>
