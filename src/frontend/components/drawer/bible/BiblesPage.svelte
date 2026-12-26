<script lang="ts">
    import { activePopup, activeTriggerFunction, dictionary, drawerTabsData, scriptureSettings } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getNormalizedKey } from "../../../utils/shortcuts"
    import Icon from "../../helpers/Icon.svelte"
    import { selectTextOnFocus } from "../../helpers/inputActions"
    import Button from "../../inputs/Button.svelte"
    import Scripture from "./Scripture.svelte"

    let searchValue = ""
    let searchElem: HTMLInputElement | undefined

    // single spaces only (same as the drawer search)
    $: searchValue = searchValue.trim().replace(/\s+/g, " ") + (searchValue.endsWith(" ") ? " " : "")

    $: if ($activeTriggerFunction === "drawer_search") focusSearch()
    function focusSearch() {
        setTimeout(() => searchElem?.focus())
    }

    function keydown(e: KeyboardEvent) {
        if (e.shiftKey || e.altKey || !(e.ctrlKey || e.metaKey) || $activePopup) return
        if (getNormalizedKey(e) === "f") focusSearch()
    }

    function searchKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") searchValue = ""
    }
</script>

<svelte:window on:keydown={keydown} />

<div class="biblesPage">
    <div class="searchBar">
        <Icon id="search" size={1.2} white />
        <input bind:this={searchElem} class="search edit" type="text" placeholder={translateText("scripture.find_verse", $dictionary)} bind:value={searchValue} on:keydown={searchKeydown} use:selectTextOnFocus />
        {#if searchValue.length}
            <Button
                title={translateText("clear.search", $dictionary)}
                on:click={() => {
                    searchValue = ""
                    searchElem?.focus()
                }}
            >
                <Icon id="clear" white />
            </Button>
        {/if}
        <Button title={translateText("edit.options", $dictionary)} on:click={() => activePopup.set("drawer_search_options")}>
            <Icon id="options" white={!$scriptureSettings.enterSwapped} />
        </Button>
    </div>

    <div class="content">
        <Scripture active={$drawerTabsData.scripture?.activeSubTab || null} bind:searchValue />
    </div>
</div>

<style>
    .biblesPage {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .searchBar {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        padding-inline-start: 12px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .searchBar :global(button) {
        height: 100%;
    }

    .search {
        flex: 1;
        height: 100%;
        min-width: 0;

        background-color: transparent;
        color: var(--text);
        font-size: 1.1em;
        font-family: inherit;
        border: none;
        outline: none;
    }
    .search::placeholder {
        color: inherit;
        opacity: 0.4;
    }

    .content {
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }
</style>
