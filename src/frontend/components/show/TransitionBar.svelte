<script lang="ts">
    import { activePage, activePopup, outputs, popupData, selected, styles, transitionData } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getTransitionDuration, getTransitionKind, simpleKinds, withDuration, withKind, type SimpleKind, type TransitionTarget } from "../../utils/transitionKind"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import SlideSizeSlider from "./SlideSizeSlider.svelte"

    // Always visible below the slides: how the words & backgrounds change, and how fast.

    const MAX_SECONDS = 3
    const targets: TransitionTarget[] = ["text", "media"]
    let target: TransitionTarget = "text"

    $: current = $transitionData[target]
    $: kind = getTransitionKind(current, target)
    $: isSimple = (simpleKinds[target] as string[]).includes(kind)
    $: seconds = getTransitionDuration(current, target) / 1000

    // a theme can have its own transition, and that is used instead
    $: hasThemeTransition = Object.values($outputs).some((a) => a.enabled && !a.stageOutput && $styles[a.style || ""]?.transition?.[target])

    function setKind(newKind: SimpleKind) {
        transitionData.update((a) => ({ ...a, [target]: withKind(a[target], newKind, target) }))
    }

    function setSeconds(e: Event) {
        const value = Number((e.target as HTMLInputElement).value)
        transitionData.update((a) => ({ ...a, [target]: withDuration(a[target], Math.round(value * 1000), target) }))
    }

    // otherwise the arrow keys would change the speed instead of the slide
    const blur = (e: Event) => (e.target as HTMLElement).blur()

    function openMore() {
        // the popup would change just the selected slides
        selected.set({ id: null, data: [] })
        popupData.set({ tab: target })
        activePopup.set("transition")
    }
</script>

<div class="transitionBar" data-testid="transition_bar">
    <span class="label" data-title={translateText("popup.transition")}><Icon id="transition" size={1.1} white right /><span class="text"><T id="popup.transition" /></span></span>

    <div class="buttons targets">
        {#each targets as id}
            <MaterialButton isActive={target === id} title="transition_bar.{id}_tip" on:click={() => (target = id)}><T id="transition_bar.{id}" /></MaterialButton>
        {/each}
    </div>

    <div class="buttons kinds" data-testid="transition_kinds">
        {#each simpleKinds[target] as id}
            <MaterialButton isActive={kind === id} title="transition_bar.{id}_tip" on:click={() => setKind(id)}><T id="transition_bar.{id}" /></MaterialButton>
        {/each}
        <MaterialButton isActive={!isSimple} title="transition_bar.more_tip" on:click={openMore}>
            {#if isSimple}
                <T id="transition_bar.more" />…
            {:else}
                <T id={kind === "custom" ? "transition_bar.custom" : `transition.${kind}`} />
            {/if}
        </MaterialButton>
    </div>

    <label class="speed" class:disabled={kind === "cut"} data-title={translateText(kind === "cut" ? "transition_bar.cut_tip" : "transition_bar.speed_tip")}>
        <span class="text"><T id="transition_bar.speed" /></span>
        <input type="range" min="0.1" max={Math.max(MAX_SECONDS, seconds)} step="0.1" value={seconds} disabled={kind === "cut"} on:input={setSeconds} on:change={blur} on:pointerup={blur} />
        <span class="seconds">{kind === "cut" ? "—" : `${Number(seconds.toFixed(2))} s`}</span>
    </label>

    {#if hasThemeTransition}
        <span class="note" data-title={translateText("transition_bar.theme_tip")}><Icon id="info" size={0.8} white right /><T id="transition_bar.theme" /></span>
    {/if}

    {#if $activePage === "show"}
        <SlideSizeSlider />
    {/if}
</div>

<style>
    .transitionBar {
        container-type: inline-size;

        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
        flex-shrink: 0;

        padding: 4px 10px;
        font-size: 0.85em;

        background-color: var(--primary-darkest);
        border-top: 1px solid var(--primary-lighter);
    }

    .label,
    .note {
        display: flex;
        align-items: center;
        white-space: nowrap;
    }
    .label {
        font-weight: 600;
    }

    .buttons {
        display: flex;
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        overflow: hidden;
    }
    .buttons :global(button) {
        padding: 4px 10px !important;
        border-radius: 0;
        font-weight: normal;
        white-space: nowrap;
    }
    .buttons :global(button.isActive) {
        color: var(--control-text) !important;
        background-color: var(--control) !important;
    }

    .speed {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .speed.disabled {
        opacity: 0.5;
    }
    .speed input {
        width: 110px;
        accent-color: var(--secondary);
        cursor: pointer;
    }
    /* keeps everything on one row on a MacBook Air */
    @container (max-width: 1040px) {
        .speed input {
            width: 80px;
        }
    }
    @container (max-width: 900px) {
        .label .text {
            display: none;
        }
    }
    /* and in a small window */
    @container (max-width: 760px) {
        .speed .text {
            display: none;
        }
        .speed input {
            width: 60px;
        }
        .buttons :global(button) {
            padding: 4px 7px !important;
        }
    }
    .speed.disabled input {
        cursor: default;
    }
    .seconds {
        min-width: 3em;
        font-variant-numeric: tabular-nums;
    }
</style>
