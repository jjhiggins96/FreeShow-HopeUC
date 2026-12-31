<script lang="ts">
    import type { Output } from "../../../../types/Output"
    import type { StageLayout } from "../../../../types/Stage"
    import { outputs, stageShows } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import { changeStageOutputLayout, getStageResolution } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import { runMenuBarAction } from "../../menuBar/menuBar"
    import StageSlide from "../../stage/StageSlide.svelte"
    import { getMenuPosition } from "../preview/menuPosition"

    // One stage screen and what it shows, click to choose another layout

    export let screen: Output & { id: string }
    /** the ones that can be chosen */
    export let layouts: (StageLayout & { id: string })[]

    $: currentId = screen.stageOutput || ""
    $: current = $stageShows[currentId]

    // tall screens are not taller than the others in the list
    $: resolution = getStageResolution(screen.id, $outputs)
    $: pictureWidth = Math.min(76, (43 * resolution.width) / resolution.height)

    let open = false
    let button: HTMLButtonElement
    let menu: HTMLElement | undefined
    let position = ""

    function toggle(e: MouseEvent) {
        open = !open
        // space and the arrow keys should still change the slide after a click (detail is 0 when a key was used)
        if (e.detail) button.blur()
        if (open) position = getMenuPosition(button, Math.min(500, layouts.length * 54 + 60))
    }

    function choose(stageLayoutId: string) {
        open = false
        changeStageOutputLayout({ outputId: screen.id, stageLayoutId })
    }

    function edit() {
        open = false
        runMenuBarAction("edit_layouts")
    }

    function mousedown(e: MouseEvent) {
        if (!open || button?.contains(e.target as Node) || menu?.contains(e.target as Node)) return
        open = false
    }

    function keydown(e: KeyboardEvent) {
        if (!open || e.key !== "Escape") return
        // only close the menu, don't clear the screens
        e.preventDefault()
        e.stopImmediatePropagation()
        open = false
    }

    const showSelected = (elem: HTMLElement) => elem.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" })
</script>

<svelte:window on:mousedown={mousedown} on:keydown|capture={keydown} on:resize={() => (open = false)} />

<div class="stageScreen" data-testid="stage_screen">
    <button bind:this={button} class="current" class:open aria-haspopup="listbox" aria-expanded={open} data-title={translateText("stage.choose_layout")} on:click={toggle}>
        <span class="names">
            <span class="name">{screen.name || "—"}</span>
            <span class="layout">{current?.name || "—"}</span>
        </span>
        <span class="picture">
            {#if current}
                {#key currentId}
                    <span style="width: {pictureWidth}px;"><StageSlide id={currentId} layout={current} outputId={screen.id} pictureOnly /></span>
                {/key}
            {/if}
        </span>
        <Icon id="unfold" size={1.1} white />
    </button>

    {#if open}
        <div bind:this={menu} class="menu" style={position} data-testid="stage_layout_menu" use:showSelected>
            <div class="options" role="listbox">
                {#each layouts as layout (layout.id)}
                    <button role="option" aria-selected={layout.id === currentId} data-title={layout.name} on:click={() => choose(layout.id)}>
                        <span class="check">
                            {#if layout.id === currentId}<Icon id="check" size={0.9} white />{/if}
                        </span>
                        <span class="picture">
                            <span style="width: {pictureWidth}px;"><StageSlide id={layout.id} {layout} outputId={screen.id} pictureOnly /></span>
                        </span>
                        <span class="name">{layout.name || "—"}</span>
                    </button>
                {:else}
                    <p class="none"><T id="empty.layouts" /></p>
                {/each}
            </div>
            <button class="edit" on:click={edit}><T id="menu_bar.edit_layouts" /></button>
        </div>
    {/if}
</div>

<style>
    button {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;

        font: inherit;
        color: var(--text);
        text-align: start;
        background-color: transparent;
        border: none;
        cursor: pointer;
    }

    .stageScreen {
        border-bottom: 1px solid var(--primary-lighter);
    }
    .current:hover,
    .current.open {
        background-color: var(--hover);
    }

    .names {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
    }
    .name,
    .layout {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .names .name {
        font-weight: bold;
    }
    .layout {
        font-size: 0.85em;
        opacity: 0.7;
    }

    .picture {
        flex-shrink: 0;
        width: 76px;
        /* the button should get the clicks */
        pointer-events: none;

        display: flex;
        justify-content: center;
    }
    .picture > span {
        outline: 1px solid var(--primary-lighter);
    }

    .menu {
        position: fixed;
        z-index: 200;
        display: flex;
        flex-direction: column;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        box-shadow: 0 4px 14px rgb(0 0 0 / 0.5);
    }
    .options {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 4px 0;
    }
    .menu button {
        padding: 4px 10px 4px 6px;
    }
    .menu .name {
        flex: 1;
        min-width: 0;
    }
    .menu button:hover,
    .menu button:focus-visible {
        color: var(--control-text);
        background-color: var(--control);
    }
    .check {
        flex-shrink: 0;
        width: 14px;
        display: flex;
    }

    .menu .edit {
        flex-shrink: 0;
        padding: 8px 10px 8px 28px;
        border-top: 1px solid var(--primary-lighter);
    }
    .none {
        padding: 10px;
        text-align: center;
    }
</style>
