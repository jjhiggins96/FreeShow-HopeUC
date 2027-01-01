<script lang="ts">
    import type { OutVisuals, OutVisualsLayer, VisualClipSettings, VisualMood } from "../../../types/Visuals"
    import { dictionary, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import VisualsStack from "../output/layers/VisualsStack.svelte"
    import { changeCell, getGrid, selectedCell, updateColumns } from "./visuals"
    import { getCell, getOutLayers, setCell, type Cell } from "./visualsGrid"
    import { CLIP_RANGES, isSlides, TINTS, type ClipRange } from "./visualsHelper"

    // The look of the selected clip. It changes right away if it's live.

    $: grid = getGrid($visuals)
    $: cell = $selectedCell ? getCell(grid.columns, $selectedCell) : null
    $: clip = grid.clips.find((a) => a.id === cell?.clipId)

    $: ranges = (Object.keys(CLIP_RANGES) as ClipRange[]).filter((a) => a !== "speed" || !isSlides(clip))
    const translate = (id: string, _updater: any) => translateText(`visuals.${id}`)

    function formatValue(key: ClipRange, value: number) {
        if (key === "hue" || key === "rotation") return `${Math.round(value)}°`
        if (key === "speed") return `${Math.round(value * 100) / 100}×`
        return `${Math.round(value * 100)}%`
    }

    // PREVIEW

    let preview: OutVisuals | null = null
    $: updatePreview($selectedCell, grid)
    function updatePreview(selected: Cell | null, { layers, columns, clips }: typeof grid) {
        const layer = layers.find((a) => a.id === selected?.layerId)
        if (!selected || !layer) {
            preview = null
            return
        }
        const previous: OutVisualsLayer[] = preview?.layers || []
        // one component for all layers, so it fades from one clip to the next
        const id = "preview"
        const previewColumns = columns.map((a) => ({ ...a, cells: (a.cells?.[layer.id] ? { [id]: a.cells[layer.id] } : {}) as VisualMood["cells"] }))
        preview = { layers: getOutLayers({ layers: [{ id, name: "" }], columns: previewColumns, clips }, previous, { [id]: getCell(columns, selected) ? selected.columnId : null }, Date.now()), fade: 200 }
    }

    // CHANGE (a slider can change more often than the screens can be updated)

    let waiting: { cell: Cell; settings: VisualClipSettings } | null = null
    function slide(settings: VisualClipSettings) {
        if (!$selectedCell) return
        if (waiting && waiting.cell !== $selectedCell) flush()
        if (!waiting) setTimeout(flush, 40)
        waiting = { cell: $selectedCell, settings: { ...waiting?.settings, ...settings } }
    }
    function flush() {
        if (waiting) changeCell(waiting.cell, waiting.settings)
        waiting = null
    }

    const change = (settings: VisualClipSettings) => $selectedCell && changeCell($selectedCell, settings)
    function reset() {
        if ($selectedCell && cell) updateColumns((columns) => setCell(columns, $selectedCell!, { clipId: cell!.clipId }))
    }
    function remove() {
        if ($selectedCell) updateColumns((columns) => setCell(columns, $selectedCell!, null))
    }

    const blur = (e: Event) => (e.currentTarget as HTMLElement).blur()
</script>

<div class="panel" data-testid="clip_settings">
    <div class="preview" data-testid="clip_preview">
        <VisualsStack data={preview} let:wordsStyle
            >{#if isSlides(clip)}<p class="sample" style={wordsStyle}>Abc</p>{/if}</VisualsStack
        >
    </div>

    {#if cell && clip}
        <div class="settings">
            <div class="row">
                <p class="name">{clip.name}</p>
                {#each ["", ...TINTS] as tint}
                    {@const title = tint === "" ? translate("tint_none", $dictionary) : tint === "#ffffff" ? translate("tint_white", $dictionary) : tint}
                    <button class="tint" class:none={!tint} class:bw={tint === "#ffffff"} class:active={(cell.tint || "") === tint} style={tint && tint !== "#ffffff" ? `background-color: ${tint};` : ""} aria-label={title} data-title={title} on:click={() => change({ tint })} />
                {/each}
                <span class="space" />
                <MaterialButton variant={cell.mirror ? "contained" : "outlined"} on:click={() => change({ mirror: !cell?.mirror })} small><T id="visuals.mirror" /></MaterialButton>
                <MaterialButton variant="outlined" on:click={reset} small><T id="visuals.reset_clip" /></MaterialButton>
                <MaterialButton icon="delete" title="visuals.remove_from_grid" on:click={remove} />
            </div>
            <div class="sliders">
                {#each ranges as key}
                    {@const value = cell?.[key] ?? CLIP_RANGES[key][2]}
                    <label>
                        <span>{translate(key, $dictionary)}</span>
                        <input type="range" min={CLIP_RANGES[key][0]} max={CLIP_RANGES[key][1]} step={key === "hue" || key === "rotation" ? 1 : 0.01} {value} disabled={key === "hue" && !!cell.tint} on:input={(e) => slide({ [key]: Number(e.currentTarget.value) })} on:change={blur} on:dblclick={() => change({ [key]: CLIP_RANGES[key][2] })} />
                        <span class="value">{formatValue(key, value)}</span>
                    </label>
                {/each}
            </div>
        </div>
    {:else}
        <div class="settings empty"><p><T id="visuals.select_tip" /></p></div>
    {/if}
</div>

<style>
    .sample {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 3em;
        font-weight: bold;
        color: white;
    }
    .panel {
        display: flex;
        gap: 12px;
        margin-top: 12px;
    }

    .preview {
        position: relative;
        flex-shrink: 0;
        width: 240px;
        aspect-ratio: 16 / 9;
        overflow: hidden;
        /* mixed with each other, and not the page */
        isolation: isolate;
        background-color: black;
        border-radius: 8px;
    }

    .settings {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 8px;
        min-width: 0;
        padding: 6px 14px;
        background-color: var(--primary);
        border-radius: 8px;
    }
    .empty {
        text-align: center;
    }
    .empty p {
        white-space: normal;
    }

    .row {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .name {
        max-width: 180px;
        margin-inline-end: 8px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: bold;
    }
    .space {
        flex: 1;
    }

    .sliders {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px 24px;
    }
    label {
        display: grid;
        grid-template-columns: 6.8em 1fr 3.2em;
        align-items: center;
        gap: 6px;
        font-size: 0.9em;
    }
    input {
        min-width: 0;
        accent-color: var(--control);
    }
    input:disabled {
        opacity: 0.5;
    }
    .value {
        text-align: end;
        font-variant-numeric: tabular-nums;
    }

    .tint {
        width: 20px;
        height: 20px;
        padding: 0;
        border: none;
        border-radius: 50%;
        cursor: pointer;
    }
    .tint.none {
        background: conic-gradient(#e5534b, #d4a72c, #2da44e, #1f6feb, #8957e5, #e5534b);
    }
    .tint.bw {
        background: linear-gradient(90deg, black 50%, white 50%);
        border: 1px solid white;
    }
    .tint.active {
        box-shadow:
            0 0 0 2px var(--primary),
            0 0 0 4px white;
    }
</style>
