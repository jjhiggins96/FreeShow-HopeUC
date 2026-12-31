<script lang="ts">
    import { outLocked, outputs, visuals } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { clearVisuals, getClips, getLiveEffect, getLiveVisuals, getMoodClip, getMoods, playMood } from "./visuals"

    // Big buttons to change the visuals on the fly (right column, also in volunteer mode)

    $: clips = getClips($visuals)
    $: moods = getMoods($visuals).filter((a) => getMoodClip(a, clips))
    $: live = getLiveVisuals($outputs)
    $: isPlaying = !!live || !!getLiveEffect($outputs)

    // space and the arrow keys should still change the slide after a click
    function blur(e: MouseEvent) {
        if (e.detail) (e.currentTarget as HTMLElement).blur()
    }
</script>

<div class="moods" data-testid="mood_buttons">
    {#each moods as mood (mood.id)}
        {@const isActive = live?.moodId === mood.id && !live.covered}
        <button
            class="mood"
            class:active={isActive}
            aria-pressed={isActive}
            style="--color: {mood.color};"
            disabled={$outLocked}
            on:click={(e) => {
                blur(e)
                playMood(mood)
            }}>{mood.name || "—"}</button
        >
    {:else}
        <p class="empty"><T id="visuals.mood_empty" /></p>
    {/each}

    {#if moods.length}
        <button
            class="mood fade"
            disabled={$outLocked || !isPlaying}
            on:click={(e) => {
                blur(e)
                clearVisuals()
            }}
        >
            <Icon id="clear" size={1.1} white />
            <T id="visuals.fade_out" />
        </button>
    {/if}
</div>

<style>
    .moods {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        padding: 7px;
    }

    .mood {
        min-width: 0;
        min-height: 46px;
        padding: 6px 8px;
        overflow: hidden;
        text-overflow: ellipsis;

        font: inherit;
        font-weight: bold;
        color: var(--text);
        background-color: var(--primary);
        border: 1px solid var(--primary-lighter);
        border-inline-start: 5px solid var(--color);
        border-radius: 6px;
        cursor: pointer;
    }
    .mood:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .mood:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .mood.active,
    .mood.active:hover {
        color: white;
        background-color: var(--color);
        border-color: var(--color);
        box-shadow: 0 0 0 2px white inset;
    }

    .fade {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 36px;
        border-inline-start-width: 1px;
        border-color: var(--primary-lighter);
    }

    .empty {
        grid-column: 1 / -1;
        padding: 8px;
        white-space: normal;
        text-align: center;
    }
</style>
