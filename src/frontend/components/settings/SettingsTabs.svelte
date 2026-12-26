<script lang="ts">
    import type { SettingsTabs } from "../../../types/Tabs"
    import { activePopup, activeProfile, dictionary, profiles, settingsFocused, settingsTab } from "../../stores"
    import { translateText } from "../../utils/language"
    import { settingsTabs } from "../../values/tabs"
    import { clone } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { searchSettings } from "./settingsSearch"

    let activeTabs: SettingsTabs[] = []
    $: profile = $profiles[$activeProfile || ""]
    $: if (profile) activeTabs = clone(settingsTabs).filter((tabId) => profile.access.settings?.[tabId] !== "none")
    else activeTabs = clone(settingsTabs)

    // SEARCH

    let searchValue = ""
    $: results = searchSettings(activeTabs, searchValue, (id) => translateText(id, $dictionary))

    function searchKeydown(e: KeyboardEvent) {
        if (e.key === "Enter" && results[0]) settingsTab.set(results[0].tab)
    }

    function keydown(e: KeyboardEvent) {
        // the arrows are used by the page behind, or by an input
        if (!$settingsFocused || $activePopup || e.ctrlKey || e.metaKey) return
        if (document.activeElement !== document.body && !document.activeElement?.closest(".settingsTabs")) return
        if (e.key === "ArrowDown" || e.key === "ArrowUp") e.stopPropagation()

        let nextTab = -1
        let currentTabIndex = activeTabs.findIndex((tab) => tab === $settingsTab)

        if (e.key === "ArrowDown") {
            e.preventDefault()

            nextTab = Math.min(activeTabs.length - 1, currentTabIndex + 1)

            if ((currentTabIndex + 1 >= activeTabs.length || $settingsTab === "profiles") && !activeTabs.includes("profiles")) {
                settingsTab.set("profiles")
                return
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault()

            nextTab = Math.max(0, currentTabIndex - 1)
        }

        if (nextTab < 0) return
        settingsTab.set(activeTabs[nextTab] || "profiles")
    }
</script>

<svelte:window on:keydown|capture={keydown} />

<div class="search">
    <Icon id="search" size={0.9} white />
    <input class="edit" type="text" placeholder={translateText("main.search", $dictionary)} bind:value={searchValue} on:keydown={searchKeydown} />
    {#if searchValue}
        <MaterialButton icon="close" iconSize={0.8} title="clear.search" style="padding: 5px;" on:click={() => (searchValue = "")} />
    {/if}
</div>

<div class="main settingsTabs">
    {#each results as { tab, found }}
        <Button id="button" on:click={() => settingsTab.set(tab)} active={$settingsTab === tab} bold={false}>
            {#if tab === "looks" && !searchValue}<span class="sub" />{/if}
            <Icon id={tab} right white={$settingsTab === tab} />
            <div class="name">
                <p><T id="settings.{tab}" /></p>
                {#if found.length}<p class="found">{found.join(", ")}</p>{/if}
            </div>
        </Button>
    {:else}
        <p class="empty"><T id="empty.search" /></p>
    {/each}
</div>

<style>
    .search {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        height: 30px;
        margin: 8px;
        padding-inline-start: 8px;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
    }
    .search:focus-within {
        border-color: var(--secondary);
    }
    .search input {
        flex: 1;
        min-width: 0;
        height: 100%;
        background: none;
        border: none;
        outline: none;
        color: var(--text);
        font: inherit;
        font-size: 0.9em;
    }

    .name {
        margin: 5px;
        min-width: 0;
        text-align: start;
    }
    .found {
        font-size: 0.75em;
        opacity: 0.6;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .empty {
        padding: 10px;
        opacity: 0.6;
    }

    .main {
        display: flex;
        flex-direction: column;
        flex: 1;
        overflow: auto;
    }

    .main :global(#button) {
        padding: 0.3em 0.8em;
        width: 100%;
    }

    /* placed under Screens */
    .sub {
        width: 18px;
        flex-shrink: 0;
    }

    .main :global(button:nth-child(even)) {
        background-color: rgb(0 0 20 / 0.08);
    }

    .main :global(button.active) {
        background-color: var(--primary-darker);
    }
</style>
