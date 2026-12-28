<script context="module" lang="ts">
    export interface ScreenMenuItem {
        id: string
        label: string
        detail?: string
        icon?: string
        disabled?: boolean
        title?: string
        /** a line above it */
        separated?: boolean
        red?: boolean
    }
</script>

<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import Icon from "../../helpers/Icon.svelte"

    export let items: ScreenMenuItem[]
    export let x: number
    export let y: number

    const dispatch = createEventDispatcher<{ select: string; close: null }>()

    let elem: HTMLElement | undefined
    // keep it inside of the app
    onMount(() => {
        if (!elem) return
        const { width, height } = elem.getBoundingClientRect()
        x = Math.max(5, Math.min(x, window.innerWidth - width - 5))
        y = Math.max(5, Math.min(y, window.innerHeight - height - 5))
        elem.querySelector<HTMLElement>("button:not(:disabled)")?.focus()
    })

    function mousedown(e: MouseEvent) {
        if (!elem?.contains(e.target as Node)) dispatch("close")
    }

    function keydown(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Escape") dispatch("close")
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return

        e.preventDefault()
        const buttons = [...(elem?.querySelectorAll<HTMLElement>("button:not(:disabled)") || [])]
        const index = buttons.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)
        buttons[(index + buttons.length) % buttons.length]?.focus()
    }
</script>

<svelte:window on:mousedown|capture={mousedown} on:blur={() => dispatch("close")} />

<div class="menu" role="menu" tabindex="-1" data-testid="screen_menu" bind:this={elem} style="left: {x}px;top: {y}px;" on:keydown={keydown}>
    {#each items as item}
        {#if item.separated}<hr />{/if}
        <button role="menuitem" class:red={item.red} disabled={item.disabled} data-title={item.title || ""} on:click={() => dispatch("select", item.id)}>
            {#if item.icon}<Icon id={item.icon} size={1} white />{/if}
            <span>{item.label}</span>
            {#if item.detail}<span class="detail">{item.detail}</span>{/if}
        </button>
    {/each}
</div>

<style>
    .menu {
        position: fixed;
        z-index: 10;
        min-width: 200px;
        padding: 5px;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        box-shadow: 0 4px 16px rgb(0 0 0 / 0.5);
        outline: none;
    }

    button {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 6px 10px;

        background-color: transparent;
        color: var(--text);
        font: inherit;
        font-size: 0.9em;
        text-align: start;
        white-space: nowrap;
        border: none;
        border-radius: 4px;
        cursor: pointer;
    }
    button:hover:not(:disabled),
    button:focus-visible {
        background-color: var(--focus);
        outline: none;
    }
    button:disabled {
        opacity: 0.4;
        cursor: default;
    }
    button.red {
        color: #ff6b6b;
    }

    .detail {
        margin-inline-start: auto;
        padding-inline-start: 15px;
        opacity: 0.6;
        font-size: 0.9em;
    }

    hr {
        margin: 5px 0;
        border: none;
        border-top: 1px solid var(--primary-lighter);
    }
</style>
