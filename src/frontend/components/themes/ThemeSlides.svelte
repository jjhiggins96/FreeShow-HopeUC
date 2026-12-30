<script lang="ts">
    import { onDestroy } from "svelte"
    import { activeEdit, activePopup, contextActive, dictionary, outputs, styles, templateCategories, templates } from "../../stores"
    import { triggerClickOnEnterSpace } from "../../utils/clickable"
    import { translateText } from "../../utils/language"
    import { confirmCustom } from "../../utils/popup"
    import { getAccess } from "../../utils/profile"
    import TemplateSlide from "../drawer/pages/TemplateSlide.svelte"
    import { deleteAction } from "../helpers/clipboard"
    import Icon from "../helpers/Icon.svelte"
    import { getResolution } from "../helpers/output"
    import { getFolderAccess } from "../helpers/themeFolders"
    import { getSlideName, getThemeId, getThemeSlides, getThemesList, SLIDE_LAYOUTS, type SlideLayout } from "../helpers/themeSlides"
    import HiddenInput from "../inputs/HiddenInput.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import SelectElem from "../system/SelectElem.svelte"
    import { addThemeSlide, openSlide, renameTheme, renameThemeSlide } from "./themeEditor"

    // The slides of the theme in the editor

    $: activeId = $activeEdit.id || ""
    $: themeId = getThemeId($templates, activeId)
    $: slides = getThemeSlides($templates, themeId)

    const access = getAccess("templates")
    $: themes = getThemesList($templates).filter((a) => a.id === themeId || getFolderAccess(access, $templateCategories, a.category) === "write")
    $: readOnly = getFolderAccess(access, $templateCategories, $templates[themeId]?.category) !== "write"

    $: resolution = getResolution(null, { $outputs, $styles })

    // the thumbnails show a change shortly after it's made
    let shownSlides: typeof slides = []
    let timeout: NodeJS.Timeout | null = null
    $: updateSlides(slides)
    function updateSlides(newSlides: typeof slides) {
        if (timeout) clearTimeout(timeout)
        if (newSlides.map((a) => a.id).join() !== shownSlides.map((a) => a.id).join()) shownSlides = newSlides
        else timeout = setTimeout(() => (shownSlides = newSlides), 150)
    }
    onDestroy(() => timeout && clearTimeout(timeout))

    let elem: HTMLElement | undefined
    $: if (elem && activeId) setTimeout(() => elem?.querySelector(".slideItem.active")?.scrollIntoView({ block: "nearest" }), 50)

    let menuOpen = false
    function mousedown(e: MouseEvent) {
        if (menuOpen && !(e.target as HTMLElement)?.closest?.(".addSlide")) menuOpen = false
    }

    function add(layout: SlideLayout | "copy") {
        menuOpen = false
        addThemeSlide(activeId, layout)
    }

    // the theme itself
    let renaming = false
    $: if (themeId) renaming = false
    function focusInput(input: HTMLInputElement) {
        input.focus()
        input.select()
    }

    async function deleteTheme() {
        const id = themeId
        const name = $templates[id]?.name || ""
        if ($activePopup || !(await confirmCustom(`${translateText("theming.delete")}: <b>${name}</b><br>${translateText("popup.delete_show_confirmation?")}`))) return
        // another theme is opened (Navigation.svelte)
        deleteAction({ id: "template", data: [id] })
    }

    function click(e: MouseEvent, id: string) {
        if (e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest("input") || id === activeId) return
        openSlide(id)
    }

    function keydown(e: KeyboardEvent) {
        if (menuOpen && e.key === "Escape") {
            // the slides on the screens should not be cleared
            e.stopImmediatePropagation()
            menuOpen = false
            return
        }

        if (!["ArrowUp", "ArrowDown"].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey || $activeEdit.items?.length || $activePopup || $contextActive) return
        if ((e.target as HTMLElement)?.closest?.(".edit, input, textarea, select")) return

        const next = slides[slides.findIndex((a) => a.id === activeId) + (e.key === "ArrowDown" ? 1 : -1)]
        if (!next) return
        e.preventDefault()
        openSlide(next.id)
    }

    $: slideName = (slide: (typeof slides)[0], index: number) => translateText(getSlideName(slide), $dictionary) || `${translateText("theming.slide_name", $dictionary)} ${index + 1}`
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={keydown} />

<div class="themeSlides" data-testid="theme_slides" bind:this={elem}>
    <div class="header">
        {#if renaming}
            <input
                class="edit"
                aria-label={translateText("actions.rename", $dictionary)}
                value={$templates[themeId]?.name || ""}
                use:focusInput
                on:keydown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur()
                    else if (e.key === "Escape") renaming = false
                    e.stopPropagation()
                }}
                on:blur={(e) => {
                    if (renaming) renameTheme(themeId, e.currentTarget.value)
                    renaming = false
                }}
            />
        {:else}
            <select aria-label={translateText("theming.choose", $dictionary)} value={themeId} on:change={(e) => openSlide(e.currentTarget.value)}>
                {#each themes as theme (theme.id)}
                    <option value={theme.id}>{theme.name || translateText("main.unnamed", $dictionary)}</option>
                {/each}
            </select>
        {/if}

        <MaterialButton icon="rename" title="theming.rename" style="padding: 8px;" disabled={readOnly} on:click={() => (renaming = true)} white />
        <MaterialButton icon="delete" title="theming.delete" style="padding: 8px;" disabled={readOnly} on:click={deleteTheme} white />

        <div class="addSlide">
            <MaterialButton icon="add" title="theming.add_slide" style="padding: 8px;" disabled={readOnly} isActive={menuOpen} on:click={() => (menuOpen = !menuOpen)} white />
            {#if menuOpen}
                <div class="menu" data-testid="add_theme_slide">
                    {#each SLIDE_LAYOUTS as layout}
                        <button on:click={() => add(layout)}>{translateText(`theming.layout_${layout}`, $dictionary)}</button>
                    {/each}
                    <hr />
                    <button on:click={() => add("copy")}><Icon id="duplicate" size={0.9} white />{translateText("theming.copy_slide", $dictionary)}</button>
                </div>
            {/if}
        </div>
    </div>

    <div class="list">
        {#each shownSlides as slide, i (slide.id)}
            <SelectElem id="theme_slide" data={slide.id} class={readOnly ? "" : `context #theme_slide${i === 0 ? "_first" : ""}`} onlyRightClickSelect>
                <div class="slideItem" class:active={slide.id === activeId} aria-current={slide.id === activeId ? "true" : undefined}>
                    <div class="card" role="button" tabindex="0" style="aspect-ratio: {resolution.width}/{resolution.height};" on:click={(e) => click(e, slide.id)} on:keydown={triggerClickOnEnterSpace}>
                        <TemplateSlide templateId={slide.id} template={slide} preview />
                    </div>
                    <div class="name">
                        <span>{i + 1}.</span>
                        <HiddenInput value={slideName(slide, i)} id="theme_slide_{slide.id}" allowEmpty={false} allowEdit={!readOnly} on:edit={(e) => renameThemeSlide(slide.id, e.detail.value)} />
                    </div>
                </div>
            </SelectElem>
        {/each}
    </div>
</div>

<style>
    .themeSlides {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .header {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px 6px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    select,
    input {
        flex: 1;
        min-width: 0;
        padding: 8px;
        font: inherit;
        font-weight: 600;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        cursor: pointer;
    }
    select {
        appearance: none;
        padding-inline-end: 34px;
        /* the same arrow as in MaterialDropdown */
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'%3E%3Crect width='24' height='24' rx='5' fill='%231f6feb'/%3E%3Cpath d='M7 10l5 5 5-5' stroke='white' stroke-width='2'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 6px center;
        background-size: 20px;
    }
    input {
        cursor: text;
    }
    select:focus-visible,
    input:focus-visible {
        outline: 2px solid var(--secondary);
    }

    .addSlide {
        position: relative;
    }
    .menu {
        position: absolute;
        top: calc(100% + 4px);
        inset-inline-end: 0;
        z-index: 20;
        display: flex;
        flex-direction: column;
        min-width: 190px;
        padding: 4px 0;
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        box-shadow: 0 6px 24px rgb(0 0 0 / 0.5);
    }
    .menu button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 14px;
        font: inherit;
        color: var(--text);
        text-align: start;
        white-space: nowrap;
        background-color: transparent;
        border: none;
        cursor: pointer;
    }
    .menu button:hover,
    .menu button:focus-visible {
        background-color: var(--hover);
    }
    hr {
        width: 100%;
        margin: 4px 0;
        border: none;
        border-top: 1px solid var(--primary-lighter);
    }

    .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 6px;
    }
    .slideItem {
        margin-bottom: 6px;
        padding: 6px;
        border-radius: 6px;
        cursor: pointer;
    }
    .slideItem:hover {
        background-color: var(--hover);
    }
    .slideItem.active {
        background-color: var(--focus);
        outline: 2px solid var(--text);
        outline-offset: -2px;
    }
    .card {
        overflow: hidden;
        border-radius: 3px;
        background-color: var(--primary-darkest);
    }
    .name {
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 6px 4px 0;
        font-size: 0.9em;
    }
</style>
