<script lang="ts">
    import { outputs, stageShows } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortByName } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { runMenuBarAction } from "../../menuBar/menuBar"
    import StageScreen from "./StageScreen.svelte"

    // Choose what the stage screens show

    const access = getAccess("stage")

    $: screens = sortByName(keysToID($outputs).filter((a) => a.enabled && a.stageOutput))
    $: layouts = sortByName(keysToID($stageShows)).filter((a) => access[a.id] !== "none" && !a.disabled)
</script>

{#each screens as screen (screen.id)}
    <StageScreen {screen} {layouts} />
{:else}
    <div class="empty">
        <p><T id="stage.no_screens" /></p>
        <MaterialButton variant="outlined" icon="screen" on:click={() => runMenuBarAction("configure_screens")} small>
            <T id="popup.screen_configuration" />
        </MaterialButton>
    </div>
{/each}

<style>
    .empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 15px;
        text-align: center;
    }
    .empty p {
        white-space: normal;
    }
</style>
