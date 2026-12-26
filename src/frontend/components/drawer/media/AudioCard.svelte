<script lang="ts">
    import { AudioPlayer } from "../../../audio/audioPlayer"
    import { addProjectItem } from "../../../converters/project"
    import { activeShow, mediaOptions, outLocked, playingAudio } from "../../../stores"
    import Icon from "../../helpers/Icon.svelte"
    import { removeExtension } from "../../helpers/media"
    import { joinTime, secondsToTime } from "../../helpers/time"
    import SelectElem from "../../system/SelectElem.svelte"
    import Card from "../Card.svelte"

    // audio file shown alongside images & videos in the media bin

    export let name: string
    export let path: string

    $: playing = $playingAudio[path]

    function click(e: any) {
        if ($outLocked || e.ctrlKey || e.metaKey || e.shiftKey) return
        AudioPlayer.start(path, { name }, { playMultiple: e.altKey })
    }

    function dblclick(e: any) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return
        addProjectItem({ id: path, name, type: "audio" })
    }
</script>

<SelectElem id="audio" class="context #audio_button" data={{ path, name }} draggable fill>
    <Card resolution={{ width: 16, height: 9 }} mode={$mediaOptions.mode} width={100} preview={$activeShow?.id === path} active={!!playing} label={removeExtension(name)} title={path} icon="music" on:click={click} on:dblclick={dblclick}>
        <div class="audio">
            <Icon id={playing ? (playing.paused ? "play" : "pause") : "music"} size={$mediaOptions.mode === "grid" ? 2.5 : 1.2} white={!playing} />
            {#if $mediaOptions.mode === "grid"}
                {#await AudioPlayer.getDuration(path) then duration}
                    <p>{joinTime(secondsToTime(duration))}</p>
                {/await}
            {/if}
        </div>
    </Card>
</SelectElem>

<style>
    .audio {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 100%;
    }
    .audio p {
        opacity: 0.7;
        font-size: 0.8em;
    }
</style>
