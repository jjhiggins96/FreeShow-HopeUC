<script lang="ts">
    import { audioFolders, audioPlaylists, audioToolView, drawerTabsData } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Audio from "../../drawer/audio/Audio.svelte"
    import DrawerSection from "../../drawer/DrawerSection.svelte"
    import AudioInfo from "../../drawer/info/AudioInfo.svelte"
    import AudioTabs from "../../drawer/navigation/AudioTabs.svelte"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import DropArea from "../../system/DropArea.svelte"

    // Audio in the right column: a list of playlists etc., and then their content or the mixer

    $: active = $drawerTabsData.audio?.activeSubTab || null

    const names = { all: "category.all", favourites: "category.favourites", inputs: "emitters.inputs", metronome: "audio.metronome", effects_library: "category.sound_effects" }
    $: name = $audioToolView === "mixer" ? "audio.mixer" : names[active || ""] || $audioPlaylists[active || ""]?.name || $audioFolders[active || ""]?.name || "main.unnamed"

    function openTab(e: MouseEvent) {
        const target = e.target as HTMLElement
        // renaming, or creating a new playlist
        if (e.ctrlKey || e.metaKey || !target.closest(".selectElem") || target.closest("input")) return
        audioToolView.set("content")
    }
</script>

<DrawerSection id="audio">
    {#if $audioToolView === "list"}
        <div class="context #category_audio" role="none" on:click={openTab}>
            <DropArea id="navigation" selectChildren>
                <AudioTabs />
            </DropArea>
        </div>
        <MaterialButton style="width: 100%;" title="audio.mixer" on:click={() => audioToolView.set("mixer")}>
            <Icon id="equalizer" white />
            <T id="audio.mixer" />
        </MaterialButton>
    {:else}
        <div class="top">
            <MaterialButton style="padding: 0.35em 0.6em;" title="actions.back" on:click={() => audioToolView.set("list")}>
                <Icon id="back" white />
            </MaterialButton>
            <p>{translateText(name)}</p>
        </div>

        <div class="content">
            {#if $audioToolView === "mixer"}
                <AudioInfo />
            {:else}
                <Audio {active} />
            {/if}
        </div>
    {/if}
</DrawerSection>

<style>
    .top {
        position: sticky;
        top: 0;
        z-index: 3;

        display: flex;
        align-items: center;
        background-color: var(--primary-darkest);
    }

    .content {
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }
</style>
