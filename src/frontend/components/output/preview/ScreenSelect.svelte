<script lang="ts">
    import { outputs, special } from "../../../stores"
    import { getPreviewScreens, getSingleScreen } from "./previewScreens"
    import ScreenDropdown from "./ScreenDropdown.svelte"

    // all screens down the side, or one large screen
    $: screens = getPreviewScreens($outputs)
    $: selected = getSingleScreen(screens, $special)

    function select(id: string) {
        special.update((a) => ({ ...a, outputPreviewSingle: !!id, outputPreviewId: id || a.outputPreviewId }))
    }
</script>

{#if screens.length > 1}
    <div class="screenSelect" data-testid="screen_select">
        <ScreenDropdown {screens} value={selected?.id} title="looks.choose_screen" allLabel="looks.all_screens" on:change={(e) => select(e.detail)} />
    </div>
{/if}

<style>
    .screenSelect {
        margin: 5px 5px 0;
    }
</style>
