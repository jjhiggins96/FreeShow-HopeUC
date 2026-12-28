<script lang="ts">
    import { special } from "../../stores"
    import T from "../helpers/T.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"
    import { enterServiceMode, exitServiceMode, serviceMode } from "../main/serviceMode"
    import SettingsTools from "./SettingsTools.svelte"
    import Other from "./tabs/Other.svelte"
    import OtherButtons from "./tabs/OtherButtons.svelte"

    // Kept out of the settings, as volunteers should not come across this (see openAdvancedSettings)

    function toggleServiceMode(e: CustomEvent<boolean>) {
        if (e.detail) enterServiceMode()
        // the PIN has been entered to get here
        else exitServiceMode($special.serviceModePin)
    }
</script>

<MaterialToggleSwitch label="advanced_settings.volunteer_mode" title="service_mode.enter_tip" checked={$serviceMode} on:change={toggleServiceMode} />

{#if $serviceMode}
    <p class="tip"><T id="advanced_settings.locked" /></p>
{:else}
    <div class="more">
        <Other />
        <SettingsTools tab="other" />
    </div>
    <div class="reset"><OtherButtons /></div>
{/if}

<style>
    .tip {
        margin-top: 15px;
        opacity: 0.7;
        white-space: normal;
    }
    .more {
        margin-top: 20px;
    }
    .reset {
        margin-top: 30px;
    }
</style>
