<script lang="ts">
    import { activeEdit, activePage, activePopup, dictionary, labelsDisabled, overlays, templateCategories, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import Icon from "../helpers/Icon.svelte"
    import { getFolderAccess } from "../helpers/themeFolders"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { openOverlayEditor, openThemeEditor } from "../themes/themeEditor"

    // The editors that are not for the open song

    export let open = false

    const access = getAccess("templates")
    $: canEditThemes = Object.values($templates).some((a) => getFolderAccess(access, $templateCategories, a?.category) === "write")

    $: editing = $activePage === "edit" ? $activeEdit.type : null
    $: editors = [
        { id: "stage", icon: "stage", active: $activePage === "stage", click: () => activePage.set("stage") },
        { id: "theme", icon: "theme", active: editing === "template", hidden: !canEditThemes, click: () => openThemeEditor() },
        { id: "overlay", icon: "overlays", active: editing === "overlay", hidden: getAccess("overlays").global === "none" || getAccess("overlays").global === "read" || !Object.keys($overlays).length, click: () => openOverlayEditor() }
    ]
    $: isActive = open || editors.some((a) => a.active)

    let elem: HTMLElement | undefined
    function mousedown(e: MouseEvent) {
        if (open && !elem?.contains(e.target as Node)) open = false
    }
    function keydown(e: KeyboardEvent) {
        if (e.key !== "Escape" || !open || $activePopup) return
        // the slides on the screens should not be cleared
        e.stopImmediatePropagation()
        open = false
    }
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={keydown} />

<div class="more" bind:this={elem}>
    <MaterialButton style="border-radius: 0;border-bottom: 2px solid var(--primary);{!$labelsDisabled ? 'padding: 0.3em 1.2em;' : ''}" title="menu._title_more" {isActive} on:click={() => (open = !open)}>
        <span class="dots"><Icon id="more" size={1.5} white={isActive} /></span>
        {#if !$labelsDisabled}<span class="label"><T id="menu.more" /></span>{/if}
    </MaterialButton>

    {#if open}
        <div class="menu" data-testid="more_menu">
            {#each editors.filter((a) => !a.hidden) as editor (editor.id)}
                <button
                    class:active={editor.active}
                    on:click={() => {
                        open = false
                        editor.click()
                    }}
                >
                    <Icon id={editor.icon} white />
                    {translateText(`menu.editor_${editor.id}`, $dictionary)}
                </button>
            {/each}
        </div>
    {/if}
</div>

<style>
    .more {
        position: relative;
        display: flex;
    }
    .dots {
        display: flex;
        transform: rotate(90deg);
    }

    .menu {
        position: absolute;
        top: calc(100% + 6px);
        inset-inline-end: 0;
        display: flex;
        flex-direction: column;
        min-width: 190px;
        padding: 6px 0;

        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 10px;
        box-shadow: 0 6px 24px rgb(0 0 0 / 0.5);

        -webkit-app-region: no-drag;
    }
    .menu button {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 16px;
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
    .menu button.active {
        background-color: var(--focus);
    }

    /* the icons are enough when there is little space */
    @media screen and (max-width: 1140px) {
        .label {
            display: none;
        }
    }
</style>
