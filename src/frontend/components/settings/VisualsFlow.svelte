<!-- The order of the signal: the visuals go into the slides, or the words go into the visuals -->

<script lang="ts">
    import { outLocked, visuals } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import { changeFlow } from "../visuals/visuals"
    import { getFlow } from "../visuals/visualsGrid"

    const flows = [
        { id: "background", steps: ["menu.visuals", "visuals.flow_slides", "visuals.flow_screens"] },
        { id: "lyrics", steps: ["visuals.lyrics", "menu.visuals", "visuals.flow_screens"] }
    ] as const

    $: active = getFlow($visuals)
</script>

<h3 id="visuals_flow"><T id="visuals.flow" /></h3>
<div class="flows" role="radiogroup" aria-labelledby="visuals_flow" data-testid="visuals_flow">
    {#each flows as { id, steps }}
        <button role="radio" class:active={active === id} aria-checked={active === id} disabled={$outLocked} on:click={() => changeFlow(id)}>
            <span class="steps">
                {#each steps as step, i}
                    {#if i}<Icon id="arrow_forward" size={0.9} white />{/if}
                    <span class="step"><T id={step} /></span>
                {/each}
            </span>
            <span class="title"><T id="visuals.flow_{id}" /></span>
            <span class="description"><T id="visuals.flow_{id}_tip" /></span>
        </button>
    {/each}
</div>

<style>
    h3 {
        margin: 26px 0 10px;
        padding-inline-start: 14px;
        color: var(--text);
        font-size: 1em;
    }

    .flows {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
    }

    button {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 14px;
        font: inherit;
        color: var(--text);
        text-align: start;
        background-color: var(--primary);
        border: 2px solid var(--primary-lighter);
        border-radius: 10px;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background-color: var(--hover);
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
    button.active {
        border-color: var(--control);
    }

    .steps {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 6px;
    }
    .step {
        padding: 5px 10px;
        font-weight: bold;
        background-color: var(--primary-lighter);
        border-radius: 6px;
    }
    button.active .step {
        color: white;
        background-color: var(--control);
    }

    .title {
        font-weight: bold;
    }
    .description {
        font-size: 0.8em;
        line-height: 1.35;
        white-space: normal;
    }
</style>
