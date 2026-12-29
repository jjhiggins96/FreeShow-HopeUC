<!-- A setting with a description, and its input at the end -->

<script lang="ts">
    import T from "../helpers/T.svelte"

    export let title: string
    export let description = ""
</script>

<div class="settingsRow">
    <div class="text">
        <p class="title"><T id={title} /></p>
        {#if description}<p class="description"><T id={description} /></p>{/if}
    </div>
    <div class="input"><slot /></div>
</div>

<style>
    .settingsRow {
        display: flex;
        align-items: center;
        gap: 20px;
        padding: 10px 0;
    }

    .text {
        flex: 1;
        min-width: 0;
    }
    p {
        overflow: visible;
        white-space: normal;
    }
    .description {
        margin-top: 3px;
        font-size: 0.8em;
        line-height: 1.35;
        opacity: 0.65;
    }

    .input {
        flex-shrink: 0;
    }
</style>
