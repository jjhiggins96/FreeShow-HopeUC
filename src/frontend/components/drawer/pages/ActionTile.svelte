<script lang="ts">
    import type { Action } from "../../../../types/Show"
    import { runningActions } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getActionColor, getActionIcon } from "../../actions/actions"
    import { getContrast } from "../../helpers/color"
    import Icon from "../../helpers/Icon.svelte"

    // A big coloured button for one action, with the name below

    export let action: Action & { id: string }

    $: color = getActionColor(action)
    $: isSlide = !!action.shows?.length
    $: name = isSlide ? translateText("actions.play_on_midi") : action.name || "—"
</script>

<button class="tile" class:running={$runningActions.includes(action.id)} class:deactivated={action.enabled === false} data-title="{translateText('media.play')}: <b>{name}</b>" on:click>
    <span class="box" style="background: {color};color: {getContrast(color)};">
        {#if action.customIcon && !isSlide}
            <img src={action.customIcon} alt="" />
        {:else}
            <Icon id={isSlide ? "slide" : getActionIcon(action.id)} size={2.4} style="fill: currentColor;" white />
        {/if}
        {#if action.keypressActivate}
            <span class="key">{action.keypressActivate}</span>
        {/if}
    </span>
    <span class="name">{name}</span>
</button>

<style>
    .tile {
        width: 100%;
        min-width: 0;
        padding: 4px;

        display: flex;
        flex-direction: column;
        gap: 4px;

        background: transparent;
        color: var(--text);
        border: none;
        font: inherit;
        cursor: pointer;
    }

    .box {
        position: relative;
        width: 100%;
        aspect-ratio: 1;

        display: flex;
        align-items: center;
        justify-content: center;

        border: 1px solid rgb(255 255 255 / 0.25);
        border-radius: 10px;
        transition: filter 0.1s;
    }
    .tile:hover .box {
        filter: brightness(1.15);
    }
    .tile:active .box {
        filter: brightness(0.85);
    }
    .tile.running .box,
    .tile:focus-visible .box {
        outline: 2px solid var(--secondary);
        outline-offset: 1px;
    }
    .tile:focus-visible {
        outline: none;
    }

    img {
        width: 60%;
        height: 60%;
        object-fit: contain;
    }

    .key {
        position: absolute;
        top: 4px;
        right: 4px;
        padding: 0 5px;

        color: white;
        background-color: rgb(0 0 0 / 0.55);
        border-radius: 4px;

        font-size: 0.75em;
        font-weight: bold;
        text-transform: uppercase;
    }

    .name {
        /* two lines at most */
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
        overflow-wrap: anywhere;

        font-size: 0.8em;
        line-height: 1.25;
        text-align: center;
    }

    .deactivated {
        opacity: 0.5;
    }
    .deactivated .name {
        text-decoration: line-through;
    }
</style>
