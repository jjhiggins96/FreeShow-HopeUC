<!-- A box with rows (SettingsRow) -->

<script lang="ts">
    import T from "../helpers/T.svelte"

    export let title = ""
</script>

{#if title}<h3><T id={title} /></h3>{/if}
<div class="group">
    <slot />
</div>

<style>
    h3 {
        margin: 26px 0 10px;
        padding-inline-start: 14px;
        color: var(--text);
        font-size: 1em;
    }

    .group {
        padding: 0 14px;
        background-color: var(--primary);
        border: 1px solid var(--primary-lighter);
        border-radius: 10px;
    }
    .group :global(.settingsRow:not(:last-child)) {
        border-bottom: 1px solid var(--primary-lighter);
    }
</style>
