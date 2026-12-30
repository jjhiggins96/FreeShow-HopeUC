<script lang="ts">
    import SettingsTools from "./SettingsTools.svelte"
    import Other from "./tabs/Other.svelte"
    import OtherButtons from "./tabs/OtherButtons.svelte"

    // Kept out of the settings, as volunteers should not come across this (see openAdvancedSettings)
</script>

<Other />
<SettingsTools tab="other" />
<div class="reset"><OtherButtons /></div>

<style>
    .reset {
        margin-top: 30px;
    }
</style>
