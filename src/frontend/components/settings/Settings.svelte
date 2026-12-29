<script lang="ts">
    import { onDestroy } from "svelte"
    import SmartSettings from "../../ai/components/settings/SmartSettings.svelte"
    import { dictionary, screenOptions, settingsTab } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Tip from "../main/Tip.svelte"
    import SettingsTools from "./SettingsTools.svelte"
    import AudioGeneral from "./tabs/AudioGeneral.svelte"
    import AudioRouting from "./tabs/AudioRouting.svelte"
    import Connection from "./tabs/Connection.svelte"
    import Files from "./tabs/Files.svelte"
    import FilesButtons from "./tabs/FilesButtons.svelte"
    import General from "./tabs/General.svelte"
    import Outputs from "./tabs/Outputs.svelte"
    import OutputsTabs from "./tabs/OutputsTabs.svelte"
    import Profiles from "./tabs/Profiles.svelte"
    import ProfilesButtons from "./tabs/ProfilesButtons.svelte"
    import ProfilesTabs from "./tabs/ProfilesTabs.svelte"
    import ScreensPage from "./tabs/ScreensPage.svelte"
    import Theme from "./tabs/Theme.svelte"
    import ThemeButtons from "./tabs/ThemeButtons.svelte"
    import ThemeTabs from "./tabs/ThemeTabs.svelte"

    $: tabId = $settingsTab

    let scrolled = false
    let scrollElem: HTMLElement | undefined
    // each page starts at the top
    $: if (tabId) scrollToTop()
    function scrollToTop() {
        scrolled = false
        scrollElem?.scrollTo(0, 0)
    }
    function scroll(e) {
        scrolled = e.target.scrollTop > 0
    }

    const hints = {
        display_settings: "settings.outputs_hint",
        audio: "settings.audio_hint",
        profiles: "profile.profiles_hint",
        ai: "ai.hint<br><br>ai.privacy_details"
    }

    let showGlobalAudioOptions = false

    // back to the main page of Screens next time
    $: if (tabId !== "display_settings") screenOptions.set(false)
    onDestroy(() => screenOptions.set(false))
</script>

<main>
    <div class="title" style={scrolled ? "box-shadow: 2px 2px 4px 5px rgb(0 0 0 / 0.1);" : ""}>
        <div class="name">
            {#if $screenOptions}
                <MaterialButton icon="back" title="screen_settings.back" style="padding: 6px;" on:click={() => screenOptions.set(false)} />
            {/if}
            <h2>{translateText($screenOptions ? "screen_settings.options_title" : `settings.${tabId}`, $dictionary)}</h2>
        </div>

        <div style="display: flex;align-items: center;gap: 8px;">
            {#if hints[tabId] && (tabId !== "display_settings" || $screenOptions)}
                <Tip type="info" value={translateText(hints[tabId])} style="opacity: 0.7;" hiddenText white />
            {/if}

            {#if tabId === "audio"}
                <MaterialButton title="create_show.more_options" on:click={() => (showGlobalAudioOptions = !showGlobalAudioOptions)}>
                    <Icon id="options" white={!showGlobalAudioOptions} />
                </MaterialButton>
            {:else if tabId === "profiles"}
                <ProfilesButtons />
            {:else if tabId === "theme"}
                <ThemeButtons />
            {/if}
        </div>
    </div>

    <div class="scroll" bind:this={scrollElem} style={tabId === "audio" && !showGlobalAudioOptions ? "--padding: 20px;" : ""} on:scroll={scroll}>
        {#if tabId === "general"}
            <General />
        {:else if tabId === "display_settings"}
            {#if $screenOptions}
                <Outputs />
            {:else}
                <ScreensPage />
            {/if}
        {:else if tabId === "audio"}
            {#if showGlobalAudioOptions}
                <AudioGeneral />
            {:else}
                <AudioRouting />
            {/if}
        {:else if tabId === "connection"}
            <Connection />
        {:else if tabId === "files"}
            <Files />
        {:else if tabId === "profiles"}
            <Profiles />
        {:else if tabId === "theme"}
            <Theme />
        {:else if tabId === "ai"}
            <SmartSettings />
        {/if}

        <SettingsTools />
    </div>

    <div class="tabs">
        {#if tabId === "display_settings"}
            {#if $screenOptions}
                <OutputsTabs />
            {/if}
        {:else if tabId === "files"}
            <FilesButtons />
        {:else if tabId === "profiles"}
            <ProfilesTabs />
        {:else if tabId === "theme"}
            <ThemeTabs />
        {/if}
    </div>
</main>

<style>
    main {
        display: flex;
        flex-direction: column;
        height: 100%;

        position: relative;

        --padding: 25px;
    }

    .title {
        display: flex;
        align-items: center;
        justify-content: space-between;

        padding: 10px var(--padding);
        border-bottom: 1px solid var(--primary-lighter);

        transition: 0.2s box-shadow ease;
    }

    .name {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
    }

    h2 {
        font-size: 1.4em;
        color: var(--text);

        overflow: visible;
        margin-right: 20px;
    }

    .scroll {
        position: relative;

        overflow-y: auto;
        /* overflow-x: hidden; */
        height: 100%;
        padding: 20px var(--padding);
    }

    .tabs {
        z-index: 1;
    }
</style>
