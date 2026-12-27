<script lang="ts">
    import { setContext } from "svelte"
    import { dictionary, settingsWindow } from "../../stores"
    import { translateText } from "../../utils/language"
    import Content from "../drawer/Content.svelte"
    import DrawerInfo from "../drawer/info/Info.svelte"
    import Navigation from "../drawer/Navigation.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"

    let searchValue = ""
    let firstMatch: string | null = null

    // the drawer can be open behind the window, with its own categories
    setContext("drawerId", "calendar")
</script>

<div class="settingsCalendar">
    <div class="title">
        <MaterialButton icon="back" iconSize={1.3} title="actions.back" on:click={() => settingsWindow.set("settings")} />
        <h2>{translateText("tabs.calendar", $dictionary)}</h2>
        <input class="search edit" type="text" placeholder={translateText("main.search...", $dictionary)} bind:value={searchValue} />
    </div>

    <div class="content">
        <div class="side"><Navigation id="calendar" /></div>
        <Content id="calendar" bind:searchValue bind:firstMatch />
        <div class="info"><DrawerInfo id="calendar" /></div>
    </div>
</div>

<style>
    .settingsCalendar {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        font-size: 0.85em;
    }

    .title {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 15px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    h2 {
        flex: 1;
        color: var(--text);
        font-size: 1.6em;
    }

    .search {
        width: 220px;
        padding: 8px 10px;

        background-color: rgb(0 0 0 / 0.2);
        color: var(--text);
        font-family: inherit;
        font-size: inherit;
        border: none;
        border-radius: 4px;
    }
    .search:focus {
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }
    .search::placeholder {
        color: inherit;
        opacity: 0.4;
    }

    .content {
        display: flex;
        flex: 1;
        min-height: 0;
    }
    .side {
        position: relative;
        display: flex;
        flex-direction: column;
        width: 160px;
        overflow: hidden;
        border-inline-end: 1px solid var(--primary-lighter);
    }
    .info {
        position: relative;
        display: flex;
        flex-direction: column;
        width: 210px;
        overflow: hidden;
        border-inline-start: 1px solid var(--primary-lighter);
    }
</style>
