<script lang="ts">
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"

    export let icon: string
    export let title = ""
    export let white = true
    export let offset = 10
</script>

<div class="badge" style="top: {offset}px;left: {offset}px;" data-title={title ? translateText(title) : ""}>
    <Icon id={icon} {white} />
</div>

<style>
    .badge {
        position: absolute;

        width: 42px;
        height: 42px;

        display: flex;
        align-items: center;
        justify-content: center;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);

        padding: 10px;
        border-radius: 50%;

        z-index: 999;
    }
</style>
