<script lang="ts">
    import { outputs, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import { getPreviewScreens, getSingleScreen } from "./previewScreens"

    // all screens down the side, or one large screen
    $: screens = getPreviewScreens($outputs)
    $: selected = getSingleScreen(screens, $special)

    function select(id: string) {
        special.update((a) => ({ ...a, outputPreviewSingle: !!id, outputPreviewId: id || a.outputPreviewId }))
        open = false
    }

    // MENU

    let open = false
    let button: HTMLButtonElement
    let menu: HTMLElement | undefined
    let position = ""

    function toggle(e: MouseEvent) {
        open = !open
        // space and the arrow keys should still change the slide after a click (detail is 0 when a key was used)
        if (e.detail) button.blur()
        if (!open) return

        // not cut off by the column, and scrolls when there are more screens than there is room for
        const GAP = 4
        const box = button.getBoundingClientRect()
        const below = window.innerHeight - box.bottom
        const upwards = below < 250 && box.top > below
        position = `left: ${box.left}px;width: ${box.width}px;max-height: ${(upwards ? box.top : below) - GAP * 3}px;` + (upwards ? `bottom: ${window.innerHeight - box.top + GAP}px;` : `top: ${box.bottom + GAP}px;`)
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

{#if screens.length > 1}
    <div class="screenSelect" data-testid="screen_select">
        <button bind:this={button} class="current" class:open aria-haspopup="listbox" aria-expanded={open} data-title={translateText("looks.choose_screen")} on:click={toggle}>
            {#if selected}
                <span class="dot" style="background-color: {selected.color || 'var(--secondary)'};" />
                <p>{selected.name}</p>
            {:else}
                <Icon id="list" size={0.9} white />
                <p><T id="looks.all_screens" /></p>
            {/if}
            <Icon id="arrow_down" size={1.2} white />
        </button>

        {#if open}
            <div bind:this={menu} class="menu" style={position} role="listbox" use:showSelected>
                <button role="option" aria-selected={!selected} class:active={!selected} on:click={() => select("")}>
                    <Icon id="list" size={0.9} white />
                    <p><T id="looks.all_screens" /></p>
                </button>
                {#each screens as screen (screen.id)}
                    <button role="option" aria-selected={selected?.id === screen.id} class:active={selected?.id === screen.id} class:locked={!screen.active} data-title={screen.name} on:click={() => select(screen.id)}>
                        <span class="dot" style="background-color: {screen.color || 'var(--secondary)'};" />
                        <p>{screen.name}</p>
                        {#if screen.stageOutput}<Icon id="stage" size={0.8} white />{/if}
                    </button>
                {/each}
            </div>
        {/if}
    </div>
{/if}

<style>
    .screenSelect {
        margin: 5px 5px 0;
    }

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
    button p {
        flex: 1;
        min-width: 0;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    button:hover,
    button.active {
        background-color: var(--hover);
    }
    button.active {
        font-weight: bold;
    }
    button.locked p {
        text-decoration: line-through;
    }

    .current {
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
    }

    .dot {
        flex-shrink: 0;
        width: 10px;
        height: 10px;
        margin: 0 2px;
        border-radius: 50%;
    }

    .menu {
        position: fixed;
        z-index: 200;
        overflow-y: auto;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        box-shadow: 0 4px 14px rgb(0 0 0 / 0.5);
    }
</style>
