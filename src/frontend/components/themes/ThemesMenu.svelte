<script lang="ts">
    import { activeEdit, activePage, activePopup, activeShow, contextActive, dictionary, outputs, selected, showsCache, special, styles, templateCategories, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import Card from "../drawer/Card.svelte"
    import TemplateSlide from "../drawer/pages/TemplateSlide.svelte"
    import { keysToID, sortByName } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import { getResolution } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import { getFolderAccess, isFolderArchived, isInFolder } from "../helpers/themeFolders"
    import { getSlideName, getThemeId, getThemeSlides, isTheme } from "../helpers/themeSlides"
    import TopButton from "../inputs/TopButton.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { applyTheme } from "./applyTheme"
    import { canEditTheme } from "./themeEditor"
    import ThemeFolders from "./ThemeFolders.svelte"
    import { createSlideTheme, openThemes, themesMenuOpen } from "./openThemes"

    // The Themes button in the top bar: click a theme to use it on the open song

    const access = getAccess("templates")

    $: themes = sortByName(keysToID($templates).filter((a) => isTheme($templates, a.id) && a.settings?.mode !== "text" && getFolderAccess(access, $templateCategories, a.category) !== "none" && !isFolderArchived($templateCategories, a.category)))
    // stays open until the app is closed
    let folder = ""
    $: folderThemes = folder ? themes.filter((a) => isInFolder($templateCategories, a.category, folder)) : themes

    // the slides of a theme
    let openTheme = ""
    $: if (!$themesMenuOpen || !$templates[openTheme]) openTheme = ""
    $: themeSlides = openTheme ? getThemeSlides($templates, openTheme) : []

    $: recent = (($special.recentThemes || []) as string[]).map((id) => themes.find((a) => a.id === getThemeId($templates, id))!).filter((a, i, list) => a && list.indexOf(a) === i)

    $: isShowOpen = !!$activeShow && ($activeShow.type || "show") === "show"
    $: usedId = isShowOpen ? $showsCache[$activeShow?.id || ""]?.settings?.template || "" : ""
    $: activeId = usedId && getThemeId($templates, usedId)
    $: slidesSelected = isShowOpen && $selected.id === "slide" ? $selected.data.length : 0

    $: resolution = getResolution(null, { $outputs, $styles })

    // the thumbnails are added a few at a time
    let shown = 0
    $: if ($themesMenuOpen) showMore()
    else shown = 0
    function showMore() {
        if (shown >= themes.length) return
        setTimeout(() => (shown += 8), 30)
    }
    $: if ($themesMenuOpen && shown) showMore()

    const close = () => themesMenuOpen.set(false)

    function click(e: any, id: string) {
        // selecting, renaming
        if (e.ctrlKey || e.metaKey || e.target?.closest("input")) return
        if (applyTheme(id, e.shiftKey)) close()
        else if ($activePopup) close()
    }

    function edit(id: string) {
        activeEdit.set({ type: "template", id, items: [] })
        activePage.set("edit")
        close()
    }

    let elem: HTMLElement | undefined
    function mousedown(e: any) {
        if (!$themesMenuOpen || $contextActive || $activePopup) return
        if (!elem?.contains(e.target) && !e.target.closest(".contextMenu")) close()
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Escape" || !$themesMenuOpen || $contextActive || $activePopup || (e.target as HTMLElement)?.closest?.("input")) return
        // the slides on the screens should not be cleared
        e.stopImmediatePropagation()
        close()
    }

    // editing from the right click menu
    let previousPage = $activePage
    $: if ($activePage !== previousPage) {
        previousPage = $activePage
        close()
    }
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={keydown} />

<div class="themesMenu" bind:this={elem}>
    <TopButton id="themes" isActive={$themesMenuOpen || $activePage === "themes"} on:click={() => themesMenuOpen.set(!$themesMenuOpen)} />

    {#if $themesMenuOpen}
        <div class="menu" data-testid="themes_menu">
            <div class="header">
                <h3><T id="menu.themes" /></h3>
                <MaterialButton icon="add" title="new.template" disabled={getFolderAccess(access, $templateCategories, folder) !== "write"} on:click={() => createSlideTheme(folder)} white />
            </div>

            <p class="tip">
                {#if slidesSelected}<T id="theming.apply_selected_tip" />{:else if isShowOpen}<T id="theming.apply_tip" />{:else}<T id="theming.open_song_first" />{/if}
            </p>

            <div class="scroll">
                {#if openTheme}
                    <div class="slidesHeader">
                        <MaterialButton icon="back" title="actions.back" on:click={() => (openTheme = "")} white />
                        <p>{$templates[openTheme].name}</p>
                    </div>
                    <div class="grid" data-testid="theme_menu_slides">
                        {#each themeSlides as slide, i (slide.id)}
                            <div class="theme">
                                <Card width={100} label="{i + 1}. {translateText(getSlideName(slide), $dictionary) || `${translateText('theming.slide_name', $dictionary)} ${i + 1}`}" {resolution} active={slide.id === usedId} on:click={(e) => click(e, slide.id)}>
                                    <TemplateSlide templateId={slide.id} template={slide} preview />
                                </Card>
                                {#if canEditTheme(openTheme)}
                                    <button class="editButton" data-title={translateText("theming.edit", $dictionary)} on:click={() => edit(slide.id)}><Icon id="edit" size={0.9} white /><T id="menu.edit" /></button>
                                {/if}
                            </div>
                        {/each}
                    </div>
                {:else}
                    {#if recent.length && !folder}
                        <p class="title"><T id="theming.recent" /></p>
                        <div class="grid" data-testid="recent_themes">
                            {#each recent as theme (theme.id)}
                                <div class="theme">
                                    <Card width={100} label={theme.name} color={theme.color} {resolution} active={theme.id === activeId} on:click={(e) => click(e, theme.id)}>
                                        <TemplateSlide templateId={theme.id} template={theme} preview />
                                    </Card>
                                    {#if canEditTheme(theme.id)}
                                        <button class="editButton" data-title={translateText("theming.edit", $dictionary)} on:click={() => edit(theme.id)}><Icon id="edit" size={0.9} white /><T id="menu.edit" /></button>
                                    {/if}
                                </div>
                            {/each}
                        </div>
                        <hr />
                    {/if}

                    <ThemeFolders bind:folder {themes} />
                    <div class="grid" data-testid="all_themes">
                        {#each folderThemes as theme, i (theme.id)}
                            {@const readOnly = getFolderAccess(access, $templateCategories, theme.category) !== "write"}
                            {@const slideCount = getThemeSlides($templates, theme.id).length}
                            <div class="theme">
                                <SelectElem id="template" data={theme.id} class="context #template_card{readOnly ? '_readonly' : theme.isDefault ? '_default' : ''}" onlyRightClickSelect fill>
                                    <Card width={100} label={theme.name} renameId="template_{theme.id}" color={theme.color} {resolution} active={theme.id === activeId} on:click={(e) => click(e, theme.id)}>
                                        {#if i < shown}
                                            <TemplateSlide templateId={theme.id} template={theme} preview />
                                        {/if}
                                    </Card>
                                </SelectElem>
                                {#if !readOnly}
                                    <button class="editButton" data-title={translateText("theming.edit", $dictionary)} on:click={() => edit(theme.id)}><Icon id="edit" size={0.9} white /><T id="menu.edit" /></button>
                                {/if}
                                {#if slideCount > 1}
                                    <button class="slideCount" data-title={translateText("theming.show_slides", $dictionary)} on:click={() => (openTheme = theme.id)}>{slideCount} <T id="theming.slides" /></button>
                                {/if}
                            </div>
                        {/each}
                    </div>
                {/if}
            </div>

            <div class="footer">
                <MaterialButton icon="options" style="width: 100%;" on:click={() => openThemes()}><T id="theming.manage" /></MaterialButton>
            </div>
        </div>
    {/if}
</div>

<style>
    .themesMenu {
        position: relative;
        display: flex;
    }

    .menu {
        position: absolute;
        top: calc(100% + 6px);
        left: 50%;
        transform: translateX(-50%);
        z-index: 210;

        display: flex;
        flex-direction: column;
        width: 560px;
        max-width: 90vw;
        max-height: min(720px, 80vh);

        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 10px;
        box-shadow: 0 6px 24px rgb(0 0 0 / 0.5);

        -webkit-app-region: no-drag;
    }

    .header {
        display: flex;
        align-items: center;
        padding: 6px 8px 0 16px;
    }
    .header h3 {
        flex: 1;
    }

    .tip {
        flex-shrink: 0;
        line-height: 1.4;
        padding: 2px 16px 8px;
        font-size: 0.85em;
        white-space: normal;
        opacity: 0.7;
        border-bottom: 1px solid var(--primary-lighter);
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 8px;
    }
    .title {
        padding: 2px 8px;
        font-weight: 600;
        opacity: 0.8;
    }
    hr {
        margin: 8px;
        border: none;
        border-top: 1px solid var(--primary-lighter);
    }

    .grid {
        display: flex;
        flex-wrap: wrap;
    }
    .theme {
        position: relative;
        width: 33.33%;
        padding: 3px;
    }
    .editButton {
        right: 8px;
        display: flex;
        align-items: center;
        gap: 5px;
        opacity: 0;
    }
    .theme:hover .editButton,
    .editButton:focus-visible {
        opacity: 1;
    }

    .slideCount {
        left: 8px;
    }
    .editButton,
    .slideCount {
        position: absolute;
        top: 8px;
        z-index: 3;
        padding: 3px 8px;
        font: inherit;
        font-size: 0.8em;
        color: white;
        background-color: rgb(0 0 0 / 0.75);
        border: 1px solid rgb(255 255 255 / 0.4);
        border-radius: 10px;
        cursor: pointer;
    }
    .editButton:hover,
    .editButton:focus-visible,
    .slideCount:hover,
    .slideCount:focus-visible {
        color: black;
        background-color: white;
    }
    .slidesHeader {
        display: flex;
        align-items: center;
        gap: 4px;
        padding-bottom: 4px;
        font-weight: 600;
    }

    .editButton:hover :global(svg),
    .editButton:focus-visible :global(svg) {
        fill: black;
    }

    .footer {
        border-top: 1px solid var(--primary-lighter);
        padding: 4px;
    }
</style>
