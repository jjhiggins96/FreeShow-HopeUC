<script lang="ts">
    import { activeStyle, outputs, styles } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { keysToID, sortByName } from "../../helpers/array"
    import { getOwnStyle } from "../../helpers/looks"
    import { setOwnTheme } from "../../helpers/looksStore"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    $: screens = sortByName(keysToID($outputs).filter((a) => a.enabled && !a.stageOutput))
</script>

<!-- which screens have the theme (a look can still replace it) -->
{#if $styles[$activeStyle]}
    {#each screens as screen (screen.id)}
        {@const used = getOwnStyle(screen) === $activeStyle}
        <MaterialButton variant="outlined" style="padding: 6px 10px;font-size: 0.85em;" icon={used ? "check" : "display_settings"} disabled={used} on:click={() => setOwnTheme(screen.id, $activeStyle)} white>
            {used ? screen.name : `${translateText("theming.put_on")} ${screen.name}`}
        </MaterialButton>
    {/each}
{/if}
