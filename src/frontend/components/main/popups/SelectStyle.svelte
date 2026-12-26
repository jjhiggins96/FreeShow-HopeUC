<script lang="ts">
    import { openScreenTheme } from "../../themes/openThemes"
    import ScreenThemePreview from "../../themes/ScreenThemePreview.svelte"
    import { uid } from "uid"
    import { activePopup, currentOutputSettings, outputs, popupData, styles } from "../../../stores"
    import Card from "../../drawer/Card.svelte"
    import { keysToID, sortByName } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { getResolution } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import CombinedInput from "../../inputs/CombinedInput.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Center from "../../system/Center.svelte"

    let outputStyles = sortByName(keysToID($styles))

    let active: string = $popupData.active || ""
    let outputId: string = $currentOutputSettings || ""
    let skip = !!$popupData.skip

    function select(selectedId: string) {
        active = selectedId

        if ($popupData.trigger) {
            $popupData.trigger(selectedId)
        }

        popupData.set({ id: "select_style", value: selectedId })

        setTimeout(() => {
            setTimeout(() => ($activePopup === null ? popupData.set({}) : null), 200) // reset after closing
            activePopup.set(null)
        })
    }

    $: outputData = $outputs[outputId]?.out ? { ...$outputs[outputId].out, scene: null } : undefined

    function createNew() {
        const styleId = uid()
        history({ id: "UPDATE", newData: { data: { name: "" } }, oldData: { id: styleId }, location: { page: "settings", id: "settings_style" } })
        select(styleId)
        openScreenTheme(styleId)
    }
</script>

<MaterialButton class="popup-options" icon="add" iconSize={1.3} title="new.style" on:click={createNew} white />

<div style="position: relative;height: 100%;width: calc(100vw - (var(--navigation-width) + 20px) * 2);overflow-y: auto;">
    {#if outputStyles.length}
        <div class="grid">
            {#each outputStyles as style}
                {@const resolution = getResolution(null, null, false, outputId, style.id)}
                <Card width={25} active={active === style.id} label={style.name} {resolution} on:click={() => select(style.id)}>
                    <ScreenThemePreview styleId={style.id} {style} {resolution} {outputId} out={outputData} />
                </Card>
            {/each}

            <!-- <Card label="Create new" icon="add" resolution={getResolution(null, null, false, outputId)} on:click={() => select("")} /> -->
        </div>
    {:else}
        <Center size={1.2} faded style="height: 100px;padding-top: 20px;">
            <T id="empty.general" />
        </Center>
    {/if}
</div>

{#if skip}
    <CombinedInput style="margin: 6px;margin-top: 10px;width: initial;">
        <MaterialButton style="width: 100%;" icon="arrow_forward" on:click={() => activePopup.set(null)}>
            <T id="guide.skip" />
        </MaterialButton>
    </CombinedInput>
{/if}

<style>
    .grid {
        display: flex;
        flex-wrap: wrap;
        flex: 1;
        padding: 5px;
        place-content: flex-start;
    }

    .grid :global(.main) {
        align-self: center;
    }
</style>
