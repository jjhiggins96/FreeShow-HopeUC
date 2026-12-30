<script lang="ts" context="module">
    import { writable, type Writable } from "svelte/store"

    /** the last position & size is used when it's opened again */
    const settingsArea: Writable<Area | null> = writable(null)
</script>

<script lang="ts">
    import { onDestroy } from "svelte"
    import { dictionary, settingsFocused, settingsWindow } from "../../stores"
    import { startResizing, stopResizing } from "../../utils/cursor"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Tip from "../main/Tip.svelte"
    import AdvancedSettings from "./AdvancedSettings.svelte"
    import ScreenConfiguration from "./ScreenConfiguration.svelte"
    import Settings from "./Settings.svelte"
    import SettingsCalendar from "./SettingsCalendar.svelte"
    import SettingsTabs from "./SettingsTabs.svelte"
    import VolunteerMode from "./VolunteerMode.svelte"
    import Looks from "./tabs/Looks.svelte"
    import { centerArea, fitArea, messageArea, type Area } from "./settingsWindow"

    // Floats over the current page, so the slides & previews can be seen and used at the same time

    const titles = { settings: "menu.settings", calendar: "menu.settings", screens: "popup.screen_configuration", looks: "settings.looks", advanced: "advanced_settings.title", volunteer: "service_mode.volunteer_mode" }
    const icons = { settings: "settings", calendar: "settings", screens: "display_settings", looks: "looks", advanced: "options", volunteer: "lock" }

    let layerWidth = 0
    let layerHeight = 0
    $: layer = { width: layerWidth, height: layerHeight }

    $: if (!$settingsArea && layerWidth && layerHeight) settingsArea.set(centerArea(layer))
    // keep it visible when the app window is made smaller
    $: isMessage = $settingsWindow === "volunteer"
    $: area = isMessage ? messageArea(layer) : $settingsArea ? fitArea($settingsArea, layer) : null

    // MOVE / RESIZE

    let drag: { type: "move" | "resize"; x: number; y: number; area: Area } | null = null

    function startDrag(e: PointerEvent, type: "move" | "resize") {
        if (e.button !== 0 || !area || isMessage || (e.target as HTMLElement).closest("button")) return

        drag = { type, x: e.clientX, y: e.clientY, area }
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        startResizing(type === "move" ? "grabbing" : "nwse-resize")
    }

    function moveDrag(e: PointerEvent) {
        if (!drag) return

        const x = e.clientX - drag.x
        const y = e.clientY - drag.y
        const start = drag.area
        if (drag.type === "move") settingsArea.set(fitArea({ ...start, x: start.x + x, y: start.y + y }, layer))
        else settingsArea.set(fitArea({ ...start, width: Math.min(start.width + x, layerWidth - start.x), height: Math.min(start.height + y, layerHeight - start.y) }, layer))
    }

    function stopDrag() {
        if (!drag) return
        drag = null
        stopResizing()
    }

    // FOCUS

    // keys like Escape and the arrows are used by the window after clicking in it, and by the page after clicking in that
    let windowElem: HTMLElement | undefined
    settingsFocused.set(true)
    function mousedown(e: MouseEvent) {
        const target = e.target as HTMLElement
        if (target.closest?.(".popup, .contextMenu, .quicksearch")) return
        settingsFocused.set(!!windowElem?.contains(target))
    }

    onDestroy(() => {
        settingsFocused.set(false)
        stopDrag()
    })
</script>

<svelte:window on:mousedown|capture={mousedown} />

<div class="layer" bind:clientWidth={layerWidth} bind:clientHeight={layerHeight}>
    {#if area && $settingsWindow}
        <div class="window" class:focused={$settingsFocused} data-testid="settings_window" bind:this={windowElem} style="left: {area.x}px;top: {area.y}px;width: {area.width}px;height: {area.height}px;">
            <div class="bar" class:fixed={isMessage} role="none" on:pointerdown={(e) => startDrag(e, "move")} on:pointermove={moveDrag} on:pointerup={stopDrag} on:pointercancel={stopDrag}>
                <Icon id={icons[$settingsWindow]} white />
                <p>{translateText(titles[$settingsWindow], $dictionary)}</p>
                {#if $settingsWindow === "looks"}
                    <Tip type="info" value="looks.hint" style="opacity: 0.7;" hiddenText white />
                {/if}
                <MaterialButton class="window-close" icon="close" iconSize={1.1} title="actions.close [esc]" on:click={() => settingsWindow.set(null)} />
            </div>

            <div class="content">
                {#if $settingsWindow === "screens"}
                    <ScreenConfiguration />
                {:else if $settingsWindow === "looks"}
                    <div class="single"><Looks /></div>
                {:else if $settingsWindow === "advanced"}
                    <div class="single"><AdvancedSettings /></div>
                {:else if $settingsWindow === "volunteer"}
                    <div class="single"><VolunteerMode /></div>
                {:else if $settingsWindow === "calendar"}
                    <SettingsCalendar />
                {:else}
                    <div class="side">
                        <SettingsTabs />
                    </div>
                    <div class="page"><Settings /></div>
                {/if}
            </div>

            {#if !isMessage}
                <div class="resize" role="none" on:pointerdown={(e) => startDrag(e, "resize")} on:pointermove={moveDrag} on:pointerup={stopDrag} on:pointercancel={stopDrag} />
            {/if}
        </div>
    {/if}
</div>

<style>
    /* below the top bar, as the window can't be moved from there on macOS */
    .layer {
        position: absolute;
        inset: 0;
        /* over the page, but under popups & menus */
        z-index: 4000;
        pointer-events: none;
    }

    .window {
        position: absolute;
        display: flex;
        flex-direction: column;
        pointer-events: auto;

        /* no near-black areas in here: the rows are lighter than the page behind them */
        --primary-darkest: #363636;
        --primary-darker: #242424;
        --primary-lighter: #4a4a4a;

        background-color: var(--primary);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        box-shadow: 0 6px 24px rgb(0 0 0 / 0.45);
        overflow: hidden;
    }
    .window.focused {
        border-color: var(--secondary);
    }

    .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        height: 34px;
        padding-inline-start: 12px;

        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
        cursor: grab;
        user-select: none;
        touch-action: none;
    }
    .bar.fixed {
        cursor: default;
    }
    .bar p {
        flex: 1;
        font-weight: bold;
        font-size: 0.9em;
    }
    .bar :global(.window-close) {
        height: 100%;
        padding: 0 10px !important;
        border-radius: 0;
    }

    .content {
        display: flex;
        flex: 1;
        min-height: 0;
    }

    .side {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        width: 175px;
        border-inline-end: 1px solid var(--primary-lighter);
    }
    .page {
        flex: 1;
        min-width: 0;
        background-color: var(--primary-darker);
    }
    /* without a list of pages */
    .single {
        flex: 1;
        padding: 15px;
        overflow-y: auto;
    }

    .resize {
        position: absolute;
        bottom: 0;
        right: 0;
        width: 16px;
        height: 16px;
        z-index: 2;
        cursor: nwse-resize;
        touch-action: none;
        background: linear-gradient(135deg, transparent 55%, var(--text) 55%, var(--text) 62%, transparent 62%, transparent 75%, var(--text) 75%, var(--text) 82%, transparent 82%);
        opacity: 0.4;
    }
</style>
