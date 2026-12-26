<script lang="ts">
    import { focusMode } from "../../../stores"
    import Icon from "../../helpers/Icon.svelte"
    import FloatingInputs from "../../input/FloatingInputs.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import CalendarInfo from "./CalendarInfo.svelte"
    import MediaInfo from "./MediaInfo.svelte"
    import ScriptureInfo from "./ScriptureInfo.svelte"
    import ShowInfo from "./ShowInfo.svelte"
    import TemplateInfo from "./TemplateInfo.svelte"

    export let id: string

    const hasOptions = ["shows", "media", "templates", "scripture", "calendar"]
    let optionsOpen = false
    $: if (id) optionsOpen = false
</script>

<div class="main">
    {#if id === "shows"}
        <ShowInfo {optionsOpen} />
    {:else if id === "media"}
        <MediaInfo {optionsOpen} />
        <!-- {:else if id === "overlays"}
        <OverlayInfo /> -->
    {:else if id === "templates"}
        <TemplateInfo {optionsOpen} />
    {:else if id === "scripture"}
        <ScriptureInfo {optionsOpen} />
    {:else if id === "calendar"}
        <CalendarInfo {optionsOpen} />
    {/if}

    {#if hasOptions.includes(id) && !$focusMode}
        <FloatingInputs round>
            <MaterialButton isActive={optionsOpen} title="edit.options" on:click={() => (optionsOpen = !optionsOpen)}>
                <Icon size={1.1} id="options" white={!optionsOpen} />
            </MaterialButton>
        </FloatingInputs>
    {/if}
</div>

<style>
    div {
        display: flex;
        flex-direction: column;
        flex: 1;
        overflow-y: auto;
    }

    div :global(h2) {
        color: var(--text);
    }
</style>
