<script lang="ts">
    import { outLocked, outputs, playingAudio, playingMetronome } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import { isOutCleared } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import { clearAll, clearScene } from "../output/clear"

    // one big button that takes everything off the screens (slide, background, overlays, effects, scene and audio)

    $: audioCleared = !Object.values($playingAudio).filter((a) => !a.isMic).length && !$playingMetronome
    $: allCleared = isOutCleared(null, $outputs) && isOutCleared("scene", $outputs) && audioCleared

    function clear() {
        if ($outLocked) return
        clearAll(true)
        clearScene()
    }
</script>

<button class="clearAll" class:cleared={allCleared} disabled={$outLocked} on:click={clear}>
    <Icon id="clear" size={1.6} white />
    <T id="service_mode.clear_all" />
</button>

<style>
    .clearAll {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        width: 100%;
        min-height: 56px;
        border: none;
        background-color: var(--red);
        color: white;
        font-size: 1.4em;
        font-weight: bold;
        letter-spacing: 1px;
        cursor: pointer;
        font-family: inherit;
    }

    .clearAll:hover {
        filter: brightness(1.15);
    }

    .clearAll.cleared {
        opacity: 0.45;
    }

    .clearAll:disabled {
        opacity: 0.3;
        cursor: not-allowed;
    }
</style>
