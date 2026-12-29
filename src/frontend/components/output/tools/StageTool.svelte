<script lang="ts">
    import { outputs, stageShows } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortByName } from "../../helpers/array"
    import { changeStageOutputLayout } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { runMenuBarAction } from "../../menuBar/menuBar"
    import ScreenDropdown from "../preview/ScreenDropdown.svelte"
    import StageSlide from "../../stage/StageSlide.svelte"

    // Choose what the stage screens show

    const access = getAccess("stage")

    $: screens = sortByName(keysToID($outputs).filter((a) => a.enabled && a.stageOutput))
    $: layouts = sortByName(keysToID($stageShows)).filter((a) => access[a.id] !== "none" && !a.disabled)

    // all stage screens, or one of them
    let screenId = ""
    $: chosen = screens.filter((a) => a.id === screenId)
    $: changing = chosen.length ? chosen : screens

    function choose(e: MouseEvent, stageLayoutId: string) {
        // space and the arrow keys should still change the slide after a click
        if (e.detail) (document.activeElement as HTMLElement | null)?.blur()

        changing.forEach(({ id }) => changeStageOutputLayout({ outputId: id, stageLayoutId }))
    }
</script>

{#if !screens.length}
    <div class="empty">
        <p><T id="stage.no_screens" /></p>
        <MaterialButton variant="outlined" icon="screen" on:click={() => runMenuBarAction("configure_screens")} small>
            <T id="popup.screen_configuration" />
        </MaterialButton>
    </div>
{:else}
    {#if screens.length > 1}
        <div class="screens" data-testid="stage_tool_screens">
            <ScreenDropdown {screens} value={chosen[0]?.id} title="stage.choose_screen" allLabel="stage.all_screens" on:change={(e) => (screenId = e.detail)} />
        </div>
    {/if}

    {#if layouts.length}
        <div class="layouts" data-testid="stage_tool_layouts">
            {#each layouts as layout (layout.id)}
                <StageSlide id={layout.id} {layout} columns={2} active={changing.some((a) => a.stageOutput === layout.id)} selectable={false} chooseOnly on:click={(e) => choose(e, layout.id)} />
            {/each}
        </div>
    {:else}
        <div class="empty"><p><T id="empty.layouts" /></p></div>
    {/if}
{/if}

<style>
    .layouts {
        display: flex;
        flex-wrap: wrap;
        align-content: flex-start;
        padding: 5px;
    }
    .layouts :global(.slide) {
        border: 1px solid var(--primary-lighter);
        cursor: pointer;
    }
    .layouts :global(.main.active) {
        outline-color: var(--secondary);
    }

    .screens {
        padding: 5px 5px 0;
    }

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
        opacity: 0.7;
    }
</style>
