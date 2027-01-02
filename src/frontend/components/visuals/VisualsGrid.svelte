<script lang="ts">
    import { createEventDispatcher, tick } from "svelte"
    import { dictionary, outLocked, outputs, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import { confirmCustom } from "../../utils/popup"
    import { encodeFilePath, loadThumbnail, mediaSize } from "../helpers/media"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { stagedMedia } from "../output/preview/slidePreview"
    import { renameRequest } from "./gridMenu"
    import SlidesTile from "./SlidesTile.svelte"
    import { addColumn, addLayer, changeColumn, changeLayer, clearLayer, draggedMedia, getFlow, getGrid, getLiveLayers, getLiveVisuals, getStagedId, moveFader, playCell, playColumn, previewCell, putFileInCell, putInCell, removeColumn, removeLayer, selectedCell, setIsMood, updateColumns, updateLayers } from "./visuals"
    import { getColumnName, getLayerName, moveCell, moveItem, type Cell } from "./visualsGrid"
    import { BLENDS, CELL_SIZES, isSlides, MAX_LAYERS, MOOD_COLORS } from "./visualsHelper"

    /** names, colors, order... instead of playing */
    export let editing = false
    /** from the library */
    export let draggedClip = ""

    const dispatch = createEventDispatcher<{ files: { cell: Cell; files: File[] } }>()

    $: grid = getGrid($visuals)
    $: rows = grid.layers.map((layer, index) => ({ layer, index })).reverse()
    $: live = getLiveVisuals($outputs)
    $: liveLayers = getLiveLayers(live)
    $: cellSize = $visuals.cellSize || CELL_SIZES[2]
    $: clipsById = Object.fromEntries(grid.clips.map((a) => [a.id, a]))

    const translate = (id: string, _updater: any) => translateText(`visuals.${id}`)
    const isSelected = (cell: Cell, selected: Cell | null) => cell.layerId === selected?.layerId && cell.columnId === selected.columnId
    const getLiveClip = (layerId: string, layers: typeof liveLayers) => layers.find((a) => a.id === layerId)?.clip || null

    // space and the arrow keys should still change the slide after a click
    function blur(e: Event) {
        if (!(e instanceof MouseEvent) || e.detail) (e.currentTarget as HTMLElement).blur()
    }

    function clickCell(e: MouseEvent, cell: Cell) {
        blur(e)
        selectedCell.set(cell)
        if (!editing) playCell(cell)
    }

    // EDIT

    let editedColumn = ""
    let editedLayer = ""
    $: if (!editing) editedColumn = editedLayer = ""
    $: column = grid.columns.find((a) => a.id === editedColumn)
    $: layer = grid.layers.find((a) => a.id === editedLayer)

    let nameInput: HTMLInputElement | undefined
    export async function editColumn(id: string) {
        editing = true
        editedLayer = ""
        await tick()
        editedColumn = id
        await tick()
        nameInput?.select()
        document.querySelector(`[data-column="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
    }
    function editLayer(id: string) {
        editedColumn = ""
        editedLayer = id
    }

    // from the right click menus
    $: if ($renameRequest) rename($renameRequest)
    async function rename({ columnId, layerId }: NonNullable<typeof $renameRequest>) {
        renameRequest.set(null)
        if (columnId) return editColumn(columnId)
        editing = true
        await tick()
        editLayer(layerId || "")
        await tick()
        nameInput?.select()
    }

    function clickColumn(e: MouseEvent, id: string) {
        blur(e)
        if (editing) editColumn(id)
        else playColumn(id)
    }

    async function deleteColumn(id: string) {
        const isEmpty = !Object.keys(grid.columns.find((a) => a.id === id)?.cells || {}).length
        if (isEmpty || (await confirmCustom(translateText("visuals.remove_column_confirm", $dictionary)))) removeColumn(id)
    }
    async function deleteLayer(id: string) {
        const isEmpty = !grid.columns.some((a) => a.cells?.[id])
        if (isEmpty || (await confirmCustom(translateText("visuals.remove_layer_confirm", $dictionary)))) removeLayer(id)
    }

    // DRAG: from the library, the computer, or another cell

    let draggedCell: Cell | null = null
    let over: Cell | null = null
    const hasFiles = (e: DragEvent) => !draggedClip && !draggedCell && !$draggedMedia && !!e.dataTransfer?.types.includes("Files")

    function dragover(e: DragEvent, cell: Cell) {
        if (!draggedClip && !draggedCell && !$draggedMedia && !hasFiles(e)) return
        e.preventDefault()
        e.stopPropagation()
        if (e.dataTransfer) e.dataTransfer.dropEffect = draggedCell && !e.altKey ? "move" : "copy"
        over = cell
    }
    function drop(e: DragEvent, cell: Cell) {
        const from = draggedCell
        over = draggedCell = null
        if (!draggedClip && !from && !$draggedMedia && !hasFiles(e)) return
        e.preventDefault()
        e.stopPropagation()

        if (draggedClip) putInCell(cell, [draggedClip])
        else if ($draggedMedia) putFileInCell(cell, $draggedMedia)
        else if (from) updateColumns((columns) => moveCell(columns, from, cell, e.altKey))
        else dispatch("files", { cell, files: [...e.dataTransfer!.files] })
        selectedCell.set(cell)
    }
</script>

{#if editing}
    <div class="editor" data-testid="grid_editor">
        {#if column}
            {#key column.id}
                <input bind:this={nameInput} class="edit" type="text" aria-label={translate("name", $dictionary)} placeholder={getColumnName(column, grid.columns.indexOf(column), translate("column", $dictionary))} value={column.name} on:input={(e) => changeColumn(editedColumn, { name: e.currentTarget.value })} />
            {/key}
            <label><input type="checkbox" checked={!!column.isMood} on:change={(e) => setIsMood(editedColumn, e.currentTarget.checked)} />{translate("mood_button", $dictionary)}</label>
            <div class="colors">
                {#each MOOD_COLORS as color}
                    <button class="color" class:active={column.color === color} style="background-color: {color};" aria-label={color} on:click={() => changeColumn(editedColumn, { color })} />
                {/each}
            </div>
            <span class="space" />
            <MaterialButton icon="back" title="visuals.move_left" on:click={() => updateColumns((a) => moveItem(a, editedColumn, -1))} />
            <MaterialButton icon="arrow_forward" title="visuals.move_right" on:click={() => updateColumns((a) => moveItem(a, editedColumn, 1))} />
            <MaterialButton icon="add" title="visuals.insert_column" on:click={() => editColumn(addColumn(editedColumn))} />
            <MaterialButton icon="delete" title="visuals.remove_column" disabled={grid.columns.length < 2} on:click={() => deleteColumn(editedColumn)} />
        {:else if layer}
            {#key layer.id}
                <input bind:this={nameInput} class="edit" type="text" aria-label={translate("name", $dictionary)} placeholder={getLayerName(layer, grid.layers.indexOf(layer), translate("layer", $dictionary))} value={layer.name} on:input={(e) => changeLayer(editedLayer, { name: e.currentTarget.value })} />
            {/key}
            <label><input type="checkbox" checked={!!layer.keep} on:change={(e) => changeLayer(editedLayer, { keep: e.currentTarget.checked })} />{translate("keep_layer", $dictionary)}</label>
            <span class="space" />
            <MaterialButton icon="up" title="visuals.move_up" on:click={() => updateLayers((a) => moveItem(a, editedLayer, 1))} />
            <MaterialButton icon="down" title="visuals.move_down" on:click={() => updateLayers((a) => moveItem(a, editedLayer, -1))} />
            <MaterialButton icon="delete" title="visuals.remove_layer" disabled={grid.layers.length < 2} on:click={() => deleteLayer(editedLayer)} />
        {:else}
            <p><T id="visuals.edit_tip" /></p>
        {/if}
        <label class="size">
            {translate("size", $dictionary)}
            <input type="range" min={CELL_SIZES[0]} max={CELL_SIZES[1]} value={cellSize} on:input={(e) => visuals.update((a) => ({ ...a, cellSize: Number(e.currentTarget.value) }))} on:change={blur} />
        </label>
    </div>
{/if}

<div class="grid" style="--cell: {cellSize}px;" data-testid="visuals_grid">
    <div class="row columns">
        <div class="strip corner">
            {#if editing}
                <MaterialButton icon="add" disabled={grid.layers.length >= MAX_LAYERS} on:click={addLayer} small><T id="visuals.add_layer" /></MaterialButton>
            {/if}
        </div>
        {#each grid.columns as column, i (column.id)}
            {@const isLive = !!live && !live.covered && live.moodId === column.id}
            <button class="column context #visuals_column" class:live={isLive} class:selected={editedColumn === column.id} class:mood={column.isMood} style={column.isMood ? `--color: ${column.color};` : ""} disabled={$outLocked && !editing} aria-pressed={isLive} data-column={column.id} data-column-id={column.id} data-title={translate(editing ? "edit_column" : "play_column", $dictionary)} on:click={(e) => clickColumn(e, column.id)}>
                <!-- the same number is on the faders page -->
                {#if column.name}<span class="number">{i + 1}</span>{/if}{getColumnName(column, i, translate("column", $dictionary))}
            </button>
        {/each}
        <button class="column add" aria-label={translate("add_column", $dictionary)} data-title={translate("add_column", $dictionary)} on:click={() => addColumn()}><Icon id="add" white /></button>
    </div>

    {#each rows as { layer, index } (layer.id)}
        {@const liveClip = getLiveClip(layer.id, liveLayers)}
        {@const name = getLayerName(layer, index, translate("layer", $dictionary))}
        <div class="row" data-testid="layer_{index + 1}">
            <div class="strip context #visuals_layer" data-layer-id={layer.id} class:selected={editedLayer === layer.id}>
                <button class="square clear" disabled={$outLocked || !liveClip} aria-label={translate("clear_layer", $dictionary)} data-title={translate("clear_layer", $dictionary)} on:click={() => clearLayer(layer.id)}><Icon id="clear" white /></button>
                <div class="controls">
                    <div class="buttons">
                        <button class="square" class:on={layer.hidden} disabled={$outLocked} aria-pressed={!!layer.hidden} aria-label={translate("hide_layer", $dictionary)} data-title={translate("hide_layer", $dictionary)} on:click={() => changeLayer(layer.id, { hidden: !layer.hidden })}>B</button>
                        <button class="square" class:on={layer.solo} disabled={$outLocked} aria-pressed={!!layer.solo} aria-label={translate("solo_layer", $dictionary)} data-title={translate("solo_layer", $dictionary)} on:click={() => changeLayer(layer.id, { solo: !layer.solo })}>S</button>
                    </div>
                    <select
                        value={layer.blend || "normal"}
                        disabled={$outLocked}
                        aria-label={translate("blend", $dictionary)}
                        data-title={translate("blend", $dictionary)}
                        on:change={(e) => {
                            changeLayer(layer.id, { blend: BLENDS.find((a) => a === e.currentTarget.value) })
                            blur(e)
                        }}
                    >
                        {#each BLENDS as blend}
                            <option value={blend}>{translate(`blend_${blend.replace("-", "_")}`, $dictionary)}</option>
                        {/each}
                    </select>
                    <button class="name" data-title={name} on:click={() => editing && editLayer(layer.id)}>{name}</button>
                </div>
                <div class="fader" data-title={translate("fader", $dictionary)}>
                    <input type="range" min="0" max="1" step="0.01" style="--value: {layer.opacity ?? 1};" value={layer.opacity ?? 1} disabled={$outLocked} aria-label={translate("fader", $dictionary)} on:input={(e) => moveFader(layer.id, Number(e.currentTarget.value))} on:change={blur} />
                </div>
                <div class="playing" data-testid="playing">
                    {#if liveClip}
                        {#if isSlides(liveClip)}
                            <SlidesTile />
                        {:else}
                            {#await loadThumbnail(liveClip.path, mediaSize.slideSize) then src}
                                <img src={encodeFilePath(src)} alt="" draggable="false" />
                            {/await}
                        {/if}
                    {/if}
                </div>
            </div>

            {#each grid.columns as column (column.id)}
                {@const cell = { layerId: layer.id, columnId: column.id }}
                {@const clip = clipsById[column.cells?.[layer.id]?.clipId || ""]}
                {@const isOff = isSlides(clip) && getFlow($visuals) !== "lyrics"}
                <div class="cell context #visuals_cell{clip ? '' : '_empty'}" data-layer-id={layer.id} data-column-id={column.id} class:live={!!clip && liveClip?.columnId === column.id && liveClip.clipId === clip.id} class:selected={isSelected(cell, $selectedCell)} class:over={!!over && isSelected(cell, over)} role="gridcell" tabindex="-1" on:dragover={(e) => dragover(e, cell)} on:dragleave={() => (over = null)} on:drop={(e) => drop(e, cell)} on:contextmenu={() => selectedCell.set(cell)}>
                    <button
                        class="play"
                        draggable={!!clip}
                        disabled={$outLocked && !editing}
                        aria-label={clip ? clip.name : translate("empty_cell", $dictionary)}
                        class:off={isOff}
                        data-title={isOff ? translate("slides_off", $dictionary) : clip?.name || ""}
                        on:click={(e) => clickCell(e, cell)}
                        on:dragstart={(e) => {
                            draggedCell = cell
                            e.dataTransfer?.setData("text", clip?.name || "")
                        }}
                        on:dragend={() => (draggedCell = over = null)}
                    >
                        {#if clip}
                            {#if isSlides(clip)}
                                <SlidesTile />
                            {:else}
                                {#await loadThumbnail(clip.path, mediaSize.slideSize) then src}
                                    <img src={encodeFilePath(src)} alt="" draggable="false" />
                                {/await}
                            {/if}
                        {/if}
                    </button>
                    <!-- selects it and shows it in the preview, like in Resolume -->
                    <button
                        class="label"
                        class:staged={$stagedMedia?.id === getStagedId(cell)}
                        data-title={clip ? translate("preview_clip", $dictionary) : ""}
                        tabindex="-1"
                        on:click={(e) => {
                            blur(e)
                            selectedCell.set(cell)
                            if (!editing) previewCell(cell)
                        }}>{clip?.name || ""}</button
                    >
                </div>
            {/each}
        </div>
    {/each}
</div>

<style>
    .grid {
        display: flex;
        flex-direction: column;
        gap: 3px;
        overflow-x: auto;
        padding-bottom: 4px;
    }
    .row {
        display: flex;
        gap: 3px;
        width: max-content;
    }

    button {
        font: inherit;
        color: var(--text);
        border: none;
        cursor: pointer;
    }
    button:disabled {
        cursor: default;
    }

    /* LAYER */

    .strip {
        position: sticky;
        left: 0;
        z-index: 2;
        flex-shrink: 0;
        display: flex;
        gap: 3px;
        width: 290px;
        background-color: var(--primary-darker);
    }
    .strip.selected {
        outline: 2px solid var(--control);
        outline-offset: -2px;
    }
    .corner {
        align-items: center;
    }
    .square {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 26px;
        font-weight: bold;
        background-color: var(--primary);
    }
    .square:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .square.clear {
        flex: 0 0 34px;
    }
    .square.clear:disabled {
        opacity: 0.4;
    }
    .square.on {
        color: black;
        background-color: #ff8a1f;
    }
    .controls {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
    }
    .buttons {
        flex: 1;
        display: flex;
        gap: 3px;
    }
    select {
        width: 100%;
        padding: 3px 4px;
        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary);
        border: none;
    }
    .name {
        height: 22px;
        padding: 0 6px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.85em;
        text-align: start;
        background-color: var(--primary-lighter);
    }
    /* as tall as the clips, whatever is in them */
    .fader,
    .playing {
        position: relative;
    }
    .fader {
        width: 30px;
        background-color: var(--primary);
    }
    .fader input {
        writing-mode: vertical-lr;
        direction: rtl;
        position: absolute;
        inset: 5px 6px;
        width: 18px;
        height: calc(100% - 10px);
        margin: 0;
        appearance: none;
        /* like on the faders page */
        background: linear-gradient(to top, var(--control) calc(8px + var(--value) * (100% - 16px)), black 0) center / 4px 100% no-repeat;
        cursor: pointer;
    }
    .fader input::-webkit-slider-thumb {
        appearance: none;
        width: 18px;
        height: 16px;
        background:
            linear-gradient(white, white) center / 100% 2px no-repeat,
            linear-gradient(to bottom, #858585, #4d4d4d 20%, #3a3a3a);
        border: 1px solid black;
        border-radius: 3px;
    }
    .playing {
        width: 96px;
        background-color: black;
    }

    /* COLUMNS */

    .column {
        width: var(--cell);
        height: 28px;
        padding: 0 5px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.9em;
        background-color: var(--primary);
    }
    .column:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .column.mood {
        font-weight: bold;
        border-bottom: 4px solid var(--color);
    }
    .column.live,
    .column.live:hover:not(:disabled) {
        color: black;
        background-color: #ff8a1f;
    }
    .column.selected {
        outline: 2px solid var(--control);
        outline-offset: -2px;
    }
    .number {
        margin-inline-end: 6px;
        padding: 1px 5px;
        font-size: 0.85em;
        font-weight: bold;
        color: white;
        background-color: black;
        border-radius: 4px;
    }
    .column.add {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 34px;
    }

    .cell {
        display: flex;
        flex-direction: column;
        width: var(--cell);
        background-color: var(--primary);
    }
    .play {
        position: relative;
        display: block;
        width: 100%;
        padding: 0;
        aspect-ratio: 16 / 9;
        overflow: hidden;
        background-color: rgb(0 0 0 / 0.35);
    }
    .play.off,
    .play:disabled {
        opacity: 0.5;
    }
    img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .playing img {
        position: absolute;
        inset: 0;
        object-fit: contain;
    }
    .label {
        width: 100%;
        height: 22px;
        padding: 0 5px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.8em;
        text-align: start;
        background: none;
    }
    .cell.selected {
        outline: 2px solid var(--control);
        outline-offset: -2px;
    }
    .cell.selected .label {
        color: white;
        background-color: var(--control);
    }
    /* the same orange as a live slide */
    .cell.live {
        outline: 2px solid #ff8a1f;
        outline-offset: -2px;
    }
    .cell.live .label {
        color: black;
        background-color: #ff8a1f;
    }
    .cell.over {
        outline: 2px dashed white;
        outline-offset: -2px;
    }

    /* EDIT */

    .editor {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 8px;
        padding: 6px 12px;
        min-height: 46px;
        background-color: var(--primary);
        border-radius: 8px;
    }
    .editor p {
        flex: 1;
        white-space: normal;
    }
    .editor label {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.9em;
    }
    .editor input {
        accent-color: var(--control);
    }
    .editor input[type="text"] {
        width: 150px;
        padding: 7px 10px;
        font: inherit;
        color: var(--text);
        background-color: rgb(0 0 0 / 0.2);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .size input {
        width: 90px;
    }
    .space {
        flex: 1;
    }
    .colors {
        display: flex;
        gap: 6px;
    }
    .color {
        width: 20px;
        height: 20px;
        padding: 0;
        border-radius: 50%;
    }
    .color.active {
        box-shadow:
            0 0 0 2px var(--primary),
            0 0 0 4px white;
    }
    /* the same green as the preview */
    .cell .label.staged {
        color: white;
        background-color: #1e8a3c;
    }
</style>
