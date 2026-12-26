<script lang="ts">
    import CalendarTabs from "./navigation/CalendarTabs.svelte"
    import ScriptureTabs from "./navigation/ScriptureTabs.svelte"

    export let id: "shows" | "media" | "overlays" | "audio" | "effects" | "scripture" | "calendar" | "functions" | "templates" | "timers"
</script>

<div class="main">
    <div class="categories context #category_{id}">
        {#if id === "scripture"}
            <ScriptureTabs />
        {:else if id === "calendar"}
            <CalendarTabs />
        {/if}
    </div>
</div>

<style>
    .main,
    .categories {
        display: flex;
        flex-direction: column;
        flex: 1;
        overflow-y: auto;
        overflow-x: hidden;
    }

    /* .categories :global(button) {
        width: 100%;
        padding: 0.1em 0.8em !important;
        justify-content: space-between;
    }
    .tabs :global(button) {
        width: 100%;
    } */

    .tabs {
        display: flex;
        background-color: var(--primary-darker);
    }

    .source {
        display: flex;
        justify-content: center;
        color: var(--text);
        opacity: 0.5;
        padding: 10px;
        font-weight: bold;
    }
    .source:hover {
        opacity: 0.8;
    }
</style>
