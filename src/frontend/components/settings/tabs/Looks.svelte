<script lang="ts">
    import { onMount } from "svelte"
    import { activeEdit, activePage, activePopup, outputs, popupData, settingsWindow, styles, templates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { confirmCustom } from "../../../utils/popup"
    import { keysToID, sortByName } from "../../helpers/array"
    import { DEFAULT_LOOK, getLookLayers, getOwnStyle, isLayerShown, LOOK_LAYERS, setLayerShown, type LookLayer } from "../../helpers/looks"
    import { activeLook, createLook, deleteLook, getThemeFromTemplate, looks, renameLook, setLook, setOwnTheme, updateLook } from "../../helpers/looksStore"
    import { getBaseTheme, getMadeFrom } from "../../helpers/screenThemes"
    import { getResolution } from "../../helpers/output"
    import TemplateSlide from "../../drawer/pages/TemplateSlide.svelte"
    import { openScreenTheme } from "../../themes/openThemes"
    import ScreenThemePreview from "../../themes/ScreenThemePreview.svelte"
    import { openSettings } from "../openSettings"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"

    let selectedId = DEFAULT_LOOK
    onMount(() => (selectedId = $activeLook))
    $: if (selectedId !== DEFAULT_LOOK && !$looks[selectedId]) selectedId = DEFAULT_LOOK

    $: looksList = [{ id: DEFAULT_LOOK, name: translateText("looks.default") }, ...sortByName(keysToID($looks))]
    $: look = $looks[selectedId] || null
    $: isLive = $activeLook === selectedId

    // stage screens are set up with a stage layout
    $: screens = sortByName(keysToID($outputs).filter((a) => !a.stageOutput && a.enabled))

    $: columns = screens.map((screen) => {
        const data = look?.outputs[screen.id]
        const ownStyle = getOwnStyle(screen)
        const style = data?.style && $styles[data.style] ? data.style : ""
        const shownStyle = $styles[style || ownStyle] ? style || ownStyle : ""
        const template = getMadeFrom($styles[shownStyle])
        return { id: screen.id, name: screen.name, color: screen.color, style, ownStyle, shownStyle, template: $templates[template] ? template : "", layers: getLookLayers(data, $styles[style || ownStyle]) }
    })

    function newLook(copyOf = "") {
        const name = copyOf ? $looks[copyOf].name : translateText("looks.name")
        const names = Object.values($looks).map((a) => a.name)
        let number = copyOf ? 2 : 1
        while (names.includes(`${name} ${number}`)) number++
        selectedId = createLook(`${name} ${number}`, copyOf)
    }

    async function remove() {
        const id = selectedId
        if (await confirmCustom(translateText("popup.delete_show_confirmation?"))) deleteLook(id)
    }

    const toggle = (column: (typeof columns)[0], layer: LookLayer, e: any) => updateLook(selectedId, column.id, { layers: setLayerShown(column.layers, layer, e.currentTarget.checked) })

    // THEME

    function chooseTheme(column: (typeof columns)[0]) {
        const lookId = look ? selectedId : ""

        popupData.set({
            active: column.shownStyle,
            outputId: column.id,
            screenName: column.name,
            canRemove: lookId ? !!column.style : !!column.shownStyle,
            removeLabel: lookId ? "theming.use_own" : "theming.remove",
            trigger: (value: { style?: string; template?: string } | null) => {
                let id = value?.style || ""
                if (value?.template) id = getThemeFromTemplate(value.template, column.shownStyle)

                if (lookId) updateLook(lookId, column.id, { style: id || undefined })
                // back to how the screen was before a slide theme was chosen
                else setOwnTheme(column.id, value ? id : getMadeFrom($styles[column.ownStyle]) ? getBaseTheme($styles, column.ownStyle) : "")
            }
        })
        activePopup.set("select_screen_theme")
    }

    function editTheme(column: (typeof columns)[0]) {
        if (!column.template) {
            openScreenTheme(column.shownStyle)
            return
        }

        activeEdit.set({ type: "template", id: column.template, items: [] })
        // the window would cover the editor
        settingsWindow.set(null)
        activePage.set("edit")
    }
</script>

<div class="page">
    <div class="list">
        {#each looksList as item (item.id)}
            <button class="look" class:selected={selectedId === item.id} on:click={() => (selectedId = item.id)}>
                <span class="dot" class:live={$activeLook === item.id} />
                <p>{item.name}</p>
            </button>
        {/each}
        <MaterialButton variant="outlined" icon="add" style="margin-top: 8px;" on:click={() => newLook()}><T id="looks.new" /></MaterialButton>
    </div>

    <div class="editor">
        <div class="header">
            {#if look}
                <div style="flex: 1;min-width: 120px;"><MaterialTextInput label="looks.name" value={look.name} on:change={(e) => renameLook(selectedId, e.detail)} /></div>
            {:else}
                <h3><T id="looks.default" /></h3>
            {/if}

            <MaterialButton variant={isLive ? "outlined" : "contained"} icon={isLive ? "check" : "display_settings"} disabled={isLive} on:click={() => setLook(selectedId)}><T id={isLive ? "looks.live" : "looks.use"} /></MaterialButton>
            {#if look}
                <MaterialButton icon="duplicate" title="actions.duplicate" on:click={() => newLook(selectedId)} />
                <MaterialButton icon="delete" title="actions.delete" on:click={remove} />
            {/if}
        </div>

        <div class="tableScroll">
            <table>
                <thead>
                    <tr>
                        <td />
                        {#each columns as column (column.id)}
                            <th scope="col"><span style="border-bottom: 2px solid {column.color || 'transparent'};">{column.name}</span></th>
                        {/each}
                    </tr>
                </thead>
                <tbody>
                    <tr class="themeRow">
                        <th scope="row"><T id="theming.theme" /></th>
                        {#each columns as column (column.id)}
                            {@const theme = $styles[column.shownStyle]}
                            <td>
                                <div class="themeBox">
                                    <button class="theme" aria-label="{column.name}: {translateText('theming.choose')}" data-title={translateText("theming.choose")} on:click={() => chooseTheme(column)}>
                                        <div class="thumbnail">
                                            {#if column.template}
                                                <TemplateSlide templateId={column.template} template={$templates[column.template]} preview />
                                            {:else if theme}
                                                {#key column.shownStyle}
                                                    <ScreenThemePreview styleId={column.shownStyle} style={theme} resolution={getResolution(null, $styles, false, column.id, column.shownStyle)} />
                                                {/key}
                                            {:else}
                                                <Icon id="theme" size={1.6} white />
                                            {/if}
                                        </div>
                                        <span>{column.template ? $templates[column.template].name : theme?.name || translateText("theming.choose")}</span>
                                        {#if look && !column.style}<small><T id="looks.own_style" /></small>{/if}
                                    </button>
                                    {#if theme}
                                        <div class="editTheme"><MaterialButton icon="edit" iconSize={0.8} title="theming.edit" on:click={() => editTheme(column)} white /></div>
                                    {/if}
                                </div>
                            </td>
                        {/each}
                    </tr>
                    {#each LOOK_LAYERS as layer}
                        <tr>
                            <th scope="row"><T id="looks.{layer}" /></th>
                            {#each columns as column (column.id)}
                                {@const locked = layer === "standalone" && isLayerShown(column.layers, "background")}
                                <td data-title={locked ? translateText("looks.standalone_tip") : ""}>
                                    <input type="checkbox" aria-label="{column.name}: {translateText(`looks.${layer}`)}" checked={isLayerShown(column.layers, layer)} disabled={!look || locked} on:change={(e) => toggle(column, layer, e)} />
                                </td>
                            {/each}
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>

        {#if !look}
            <p class="tip"><T id="looks.default_tip" /></p>
        {:else if isLive}
            <p class="tip"><T id="looks.live_tip" /></p>
        {/if}
        {#if screens.length < 2}
            <p class="tip"><T id="looks.one_screen_tip" /></p>
            <MaterialButton variant="outlined" icon="add" on:click={() => openSettings("display_settings")}><T id="looks.add_screen" /></MaterialButton>
        {/if}
    </div>
</div>

<style>
    .page {
        display: flex;
        gap: 20px;
        align-items: flex-start;
    }

    .list {
        width: 150px;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .look {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;

        font: inherit;
        text-align: start;
        color: var(--text);
        background-color: transparent;
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    .look:hover {
        background-color: var(--hover);
    }
    .look.selected {
        background-color: var(--primary-lighter);
    }

    .dot {
        width: 8px;
        height: 8px;
        flex-shrink: 0;
        border-radius: 50%;
        border: 1px solid var(--text);
        opacity: 0.4;
    }
    .dot.live {
        background-color: #6dff85;
        border-color: #6dff85;
        opacity: 1;
    }

    .editor {
        flex: 1;
        min-width: 0;
    }

    .header {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 50px;
    }
    .header h3 {
        flex: 1;
        color: var(--text);
    }

    .tableScroll {
        overflow-x: auto;
        margin: 15px 0;
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
    }

    table {
        width: 100%;
        border-collapse: collapse;
    }
    th,
    td {
        padding: 10px 6px;
        text-align: center;
        font-weight: normal;
    }
    thead th {
        font-weight: bold;
        white-space: nowrap;
    }
    th[scope="row"] {
        width: 130px;
        text-align: end;
        white-space: normal;
        opacity: 0.8;
    }
    tbody tr {
        border-top: 1px solid var(--primary-lighter);
    }
    td:nth-child(odd):not(:first-child) {
        background-color: rgb(128 128 128 / 0.08);
    }

    input[type="checkbox"] {
        width: 20px;
        height: 20px;
        accent-color: var(--secondary);
        cursor: pointer;
    }
    input:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .themeBox {
        position: relative;
        width: 120px;
        margin: 0 auto;
    }
    .editTheme {
        position: absolute;
        top: 7px;
        right: 7px;
        background-color: rgb(0 0 0 / 0.6);
        border-radius: 4px;
    }
    .editTheme :global(button) {
        padding: 5px !important;
    }
    .theme {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
        padding: 6px;
        font: inherit;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        cursor: pointer;
    }
    .theme:hover {
        border-color: var(--secondary);
    }
    .theme span {
        max-width: 100%;
        margin-top: 4px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.9em;
    }
    .theme small {
        opacity: 0.6;
    }
    .thumbnail {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        aspect-ratio: 16/9;
        overflow: hidden;
        background-color: black;
        pointer-events: none;
    }

    .tip {
        margin-bottom: 10px;
        font-size: 0.9em;
        white-space: normal;
        opacity: 0.7;
    }
</style>
