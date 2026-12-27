<script lang="ts">
    import { activePopup, popupData, styles, templateCategories, templates } from "../../../stores"
    import Card from "../../drawer/Card.svelte"
    import TemplateSlide from "../../drawer/pages/TemplateSlide.svelte"
    import { keysToID, sortByName } from "../../helpers/array"
    import { getResolution } from "../../helpers/output"
    import { getMadeFrom } from "../../helpers/screenThemes"
    import T from "../../helpers/T.svelte"
    import { isFolderArchived, isInFolder } from "../../helpers/themeFolders"
    import { isTheme } from "../../helpers/themeSlides"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import ThemeFolders from "../../themes/ThemeFolders.svelte"
    import ScreenThemePreview from "../../themes/ScreenThemePreview.svelte"

    // choose what theme a screen has (Looks)

    const { active = "", outputId = "", screenName = "", canRemove = false, removeLabel = "theming.remove", trigger } = $popupData as { active: string; outputId: string; screenName: string; canRemove: boolean; removeLabel: string; trigger: (value: { style?: string; template?: string } | null) => void }

    const activeTemplate = getMadeFrom($styles[active])

    // the ones made from a slide theme are listed as the slide theme
    const screenThemes = sortByName(keysToID($styles)).filter((a) => !getMadeFrom(a))
    const slideThemes = sortByName(keysToID($templates).filter((a) => isTheme($templates, a.id) && a.settings?.mode !== "text" && !isFolderArchived($templateCategories, a.category)))
    let folder = ""
    $: folderThemes = folder ? slideThemes.filter((a) => isInFolder($templateCategories, a.category, folder)) : slideThemes

    const resolution = getResolution(null, null, false, outputId, active)

    let shown = 0
    function showMore() {
        shown += 8
        if (shown < slideThemes.length) setTimeout(showMore, 30)
    }
    setTimeout(showMore, 60)

    function select(value: { style?: string; template?: string } | null) {
        activePopup.set(null)
        trigger?.(value)
    }
</script>

<div class="content">
    <p class="tip"><b>{screenName}</b></p>

    <h3><T id="theming.slide_themes" /></h3>
    <p class="tip"><T id="theming.choose_slide_theme_tip" /></p>
    <ThemeFolders bind:folder themes={slideThemes} />
    <div class="grid" data-testid="choose_slide_theme">
        {#each folderThemes as theme, i (theme.id)}
            <div class="theme">
                <Card width={100} label={theme.name} color={theme.color} {resolution} active={theme.id === activeTemplate} on:click={() => select({ template: theme.id })}>
                    {#if i < shown}
                        <TemplateSlide templateId={theme.id} template={theme} preview />
                    {/if}
                </Card>
            </div>
        {/each}
    </div>

    {#if screenThemes.length}
        <h3><T id="theming.screen_themes" /></h3>
        <p class="tip"><T id="theming.screen_themes_tip" /></p>
        <div class="grid" data-testid="choose_screen_theme">
            {#each screenThemes as theme (theme.id)}
                {@const themeResolution = getResolution(null, null, false, outputId, theme.id)}
                <div class="theme">
                    <Card width={100} label={theme.name} resolution={themeResolution} active={theme.id === active} on:click={() => select({ style: theme.id })}>
                        <ScreenThemePreview styleId={theme.id} style={theme} resolution={themeResolution} />
                    </Card>
                </div>
            {/each}
        </div>
    {/if}
</div>

{#if canRemove}
    <MaterialButton variant="outlined" icon="remove_circle" style="width: 100%;margin-top: 10px;" on:click={() => select(null)}>
        <T id={removeLabel} />
    </MaterialButton>
{/if}

<style>
    .content {
        width: min(900px, 75vw);
        min-height: 0;
        overflow-y: auto;
    }
    h3 {
        margin-top: 12px;
        color: var(--text);
    }
    .tip {
        font-size: 0.9em;
        white-space: normal;
        opacity: 0.7;
    }
    .grid {
        display: flex;
        flex-wrap: wrap;
        padding: 5px 0;
    }
    .theme {
        width: 25%;
        padding: 3px;
    }
</style>
