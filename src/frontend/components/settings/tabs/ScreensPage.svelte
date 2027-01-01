<!-- Settings for all screens. The options of each screen are in Outputs.svelte -->

<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, alertMessage, autoOutput, os, outputs, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { areScreensBelowApps } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import { openLooks, openScreenConfiguration, openScreenOptions } from "../openSettings"
    import { setScreensBelowApps } from "../screens/screenConfiguration"
    import SettingsGroup from "../SettingsGroup.svelte"
    import SettingsRow from "../SettingsRow.svelte"
    import VisualsFlow from "../VisualsFlow.svelte"

    function updateSpecial(key: string, value: boolean) {
        special.update((a) => {
            if (value) a[key] = true
            else delete a[key]
            return a
        })
    }

    $: hasWindows = Object.values($outputs).some((a) => !a.invisible)

    // RENDERING (used the next time the app is opened)

    let hardwareAcceleration: boolean | null = null
    let graphicsDevice = ""
    let graphicsDevices: { value: string; label: string }[] = []

    onMount(() => {
        requestMain(Main.GET_STORE_VALUE, { file: "config", key: "disableHardwareAcceleration" }, (value) => (hardwareAcceleration = !value))
        requestMain(Main.GET_STORE_VALUE, { file: "config", key: "graphicsDevice" }, (value) => (graphicsDevice = value || ""))
        // only when there are several to choose from
        requestMain(Main.GET_GRAPHICS_DEVICES, undefined, (devices) => {
            if (!devices?.length) return
            const list = devices.map((a) => ({ value: a.value, label: a.label || translateText(a.value === "high-performance" ? "settings.gpu_high_performance" : "settings.gpu_low_power") }))
            graphicsDevices = [{ value: "", label: translateText("settings.auto") }, ...list]
        })
    })

    function setConfig(key: "disableHardwareAcceleration" | "graphicsDevice", value: boolean | string | null) {
        sendMain(Main.SET_STORE_VALUE, { file: "config", key, value })
        alertMessage.set("settings.restart_for_change")
        activePopup.set("alert")
    }
    function setHardwareAcceleration(value: boolean) {
        hardwareAcceleration = value
        setConfig("disableHardwareAcceleration", !value)
    }
    function setGraphicsDevice(value: string) {
        graphicsDevice = value
        setConfig("graphicsDevice", value || null)
    }
</script>

<div data-testid="screens_page">
    <SettingsGroup>
        <SettingsRow title="screen_settings.launch" description="screen_settings.launch_tip">
            <MaterialToggleSwitch label="" title="screen_settings.launch" checked={$autoOutput} small on:change={(e) => autoOutput.set(e.detail)} />
        </SettingsRow>
        <SettingsRow title="screen_settings.stats" description="screen_settings.stats_tip">
            <MaterialToggleSwitch label="" title="screen_settings.stats" checked={$special.outputStats} small on:change={(e) => updateSpecial("outputStats", e.detail)} />
        </SettingsRow>
        <SettingsRow title="screen_settings.ignore_background" description="screen_settings.ignore_background_tip">
            <MaterialToggleSwitch label="" title="screen_settings.ignore_background" checked={$special.ignoreSlideBackground} small on:change={(e) => updateSpecial("ignoreSlideBackground", e.detail)} />
        </SettingsRow>
        <SettingsRow title="screen_settings.keynote" description="screen_settings.keynote_tip">
            <MaterialToggleSwitch label="" title="screen_settings.keynote" checked={areScreensBelowApps($outputs)} disabled={!hasWindows} small on:change={(e) => setScreensBelowApps(e.detail)} />
        </SettingsRow>
        <!-- apparently doesn't work on some versions of macOS -->
        {#if $os.platform !== "darwin" || $special.hideCursor}
            <SettingsRow title="settings.hide_cursor_in_output">
                <MaterialToggleSwitch label="" title="settings.hide_cursor_in_output" checked={$special.hideCursor} small on:change={(e) => updateSpecial("hideCursor", e.detail)} />
            </SettingsRow>
        {/if}
    </SettingsGroup>

    <VisualsFlow />

    <SettingsGroup title="screen_settings.rendering">
        {#if graphicsDevices.length}
            <SettingsRow title="settings.graphics_device" description="screen_settings.restart_tip">
                <div style="width: 230px;">
                    <MaterialDropdown label="" value={graphicsDevice} options={graphicsDevices} on:change={(e) => setGraphicsDevice(e.detail)} />
                </div>
            </SettingsRow>
        {/if}
        <SettingsRow title="screen_settings.acceleration" description="screen_settings.acceleration_tip">
            <MaterialToggleSwitch label="" title="screen_settings.acceleration" checked={!!hardwareAcceleration} disabled={hardwareAcceleration === null} small on:change={(e) => setHardwareAcceleration(e.detail)} />
        </SettingsRow>
    </SettingsGroup>

    <div class="buttons">
        <!-- in the menu bar on macOS -->
        {#if $os.platform !== "darwin"}
            <MaterialButton variant="outlined" on:click={openLooks} small><T id="looks.edit" /></MaterialButton>
        {/if}
        <MaterialButton variant="outlined" title="screen_settings.options_tip" on:click={() => openScreenOptions()} small><T id="screen_settings.options" /></MaterialButton>
        <MaterialButton variant="outlined" on:click={openScreenConfiguration} small><T id="screen_settings.configure" /></MaterialButton>
    </div>
</div>

<style>
    .buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 14px;
    }
</style>
