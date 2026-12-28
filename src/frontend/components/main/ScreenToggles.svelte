<script lang="ts">
    import { onDestroy } from "svelte"
    import { slide } from "svelte/transition"
    import { dictionary, outputs, outputState } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import { toggleOutputs } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"
    import { areScreensOn, getScreens, toggleScreens, type ScreenGroup } from "../menuBar/menuBar"
    import { openScreenConfiguration, settingsDisabled } from "../settings/openSettings"
    import { serviceMode } from "./serviceMode"

    // Turn all audience or all stage screens on/off (the same as in the menu bar and in "Screen Configuration")

    const CONFIRM_TIME = 1800
    // a double click should not turn the screens back on
    const CLOSED_TIME = 800

    $: groups = [
        { id: "audience", icon: "people", count: getScreens("audience", $outputs).length, isOn: areScreensOn("audience", $outputs, $outputState) },
        { id: "stage", icon: "stage", count: getScreens("stage", $outputs).length, isOn: areScreensOn("stage", $outputs, $outputState) }
    ] as { id: ScreenGroup; icon: string; count: number; isOn: boolean }[]
    $: canSetUp = !$serviceMode && !$settingsDisabled

    let confirming: ScreenGroup | null = null
    let justClosed: ScreenGroup | null = null
    let confirmTimeout: NodeJS.Timeout | undefined
    let closedTimeout: NodeJS.Timeout | undefined

    function toggle(e: MouseEvent, { id, count, isOn }: (typeof groups)[0]) {
        clearTimeout(confirmTimeout)
        const confirmed = confirming === id
        confirming = null

        if (!count) {
            openScreenConfiguration()
            return
        }

        if (!isOn) {
            // ctrl/cmd: show the screen even if it covers the app
            if (e.ctrlKey || e.metaKey) toggleOutputs(getScreens(id), { force: true })
            else toggleScreens(id, true)
            return
        }

        if (!confirmed) {
            confirming = id
            confirmTimeout = setTimeout(() => (confirming = null), CONFIRM_TIME)
            return
        }

        toggleScreens(id, false)
        justClosed = id
        clearTimeout(closedTimeout)
        closedTimeout = setTimeout(() => (justClosed = null), CLOSED_TIME)
    }

    function getTitle({ id, count, isOn }: (typeof groups)[0], confirming: ScreenGroup | null) {
        if (!count) return `screen_configuration.no_${id}`
        if (confirming === id) return "menu.again_confirm"
        return `menu_bar.${isOn ? "disable" : "enable"}_${id}`
    }

    onDestroy(() => {
        clearTimeout(confirmTimeout)
        clearTimeout(closedTimeout)
    })
</script>

<div class="screens" id="screen_toggles">
    {#each groups as group (group.id)}
        <Button id="{group.id}_screens_button" title={translateText(getTitle(group, confirming), $dictionary)} class="{group.id === 'audience' ? 'context #output' : ''} toggle {group.isOn ? 'on' : 'off'}" disabled={justClosed === group.id || (!group.count && !canSetUp)} on:click={(e) => toggle(e, group)}>
            <Icon id={confirming === group.id ? "close" : group.icon} size={1.2} white />
            <p><T id="screen_configuration.{group.id}" /></p>
            <div class="indicator" />

            {#if group.isOn && confirming === group.id}
                <div class="click_again" transition:slide>
                    <T id="menu.again_confirm" />
                </div>
            {/if}
        </Button>
    {/each}
</div>

<style>
    .screens {
        display: flex;
        flex-shrink: 0;
    }

    .screens :global(button.toggle) {
        gap: 7px;
        padding: 0 10px;
        letter-spacing: 0;
        border-bottom: 2px solid transparent;
    }
    .screens :global(button.toggle.off > *) {
        opacity: 0.6;
    }
    .screens :global(button.toggle.on) {
        background-color: rgb(109 255 133 / 0.18);
        border-bottom-color: #6dff85;
    }
    .screens :global(button.toggle.on:hover) {
        background-color: rgb(109 255 133 / 0.28);
    }

    .indicator {
        flex-shrink: 0;
        width: 8px;
        height: 8px;
        padding: 0;
        border-radius: 50%;
        border: 1px solid var(--text);
    }
    .screens :global(button.toggle.on .indicator) {
        background-color: #6dff85;
        border-color: #6dff85;
    }

    .click_again {
        position: absolute;
        bottom: 0;
        inset-inline-end: 0;
        transform: translateY(100%);

        font-size: 1.1em;
        padding: 4px 10px;
        font-weight: normal;
        white-space: nowrap;
        background-color: var(--primary-darker);
        color: var(--text);

        border: 2px solid var(--secondary);
        border-top: none;
        border-inline-end: none;
    }

    /* the icons are enough when there is little space */
    @media screen and (max-width: 1150px) {
        .screens p {
            display: none;
        }
    }
    @media screen and (max-width: 950px) {
        .indicator {
            display: none;
        }
        .screens :global(button.toggle) {
            padding: 0 8px;
        }
    }
</style>
