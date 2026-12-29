<script lang="ts">
    import { activePopup, errorHasOccurred } from "../../../stores"
    import { closeApp, saveAndQuit } from "../../../utils/save"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    // everything is saved when quitting, but after an error that could break something, so then it can be skipped
    $: canSkipSaving = $errorHasOccurred

    const actions = {
        n: () => activePopup.set(null),
        q: () => canSkipSaving && closeApp(),
        y: () => saveAndQuit()
    }

    function keydown(e: KeyboardEvent) {
        if (actions[e.key]) {
            e.preventDefault()
            actions[e.key]()
        }
    }

    // auto close after X seconds if $errorHasOccurred??
</script>

<svelte:window on:keydown={keydown} />

<div class="list">
    <MaterialButton variant="outlined" style="width: 100%;" on:click={() => activePopup.set(null)}>
        <T id="popup.cancel" />
        <span>N</span>
    </MaterialButton>
    {#if canSkipSaving}
        <MaterialButton variant="outlined" style="width: 100%;" on:click={closeApp}>
            <div style="opacity: 0.7;"><T id="popup.quit" /></div>
            <span>Q</span>
        </MaterialButton>
    {/if}
    <MaterialButton variant="contained" style="margin-top: 8px;width: 100%;" on:click={() => saveAndQuit()}>
        <T id={canSkipSaving ? "popup.save_quit" : "main.quit"} />
        <span>Y</span>
    </MaterialButton>
</div>

<style>
    .list {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    span {
        display: flex;
        justify-content: end;
        align-items: center;

        position: absolute;
        inset-inline-end: 15px;

        color: inherit;
        opacity: 0.6;
        font-size: 0.9em;
    }
</style>
