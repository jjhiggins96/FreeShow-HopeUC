<script lang="ts">
    import type { OutVisuals, OutVisualsLayer, VisualClip, VisualLayer, VisualLayerSettings, VisualMood } from "../../../types/Visuals"
    import { dictionary, outLocked, outputs, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import { encodeFilePath, loadThumbnail, mediaSize } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import VisualsStack from "../output/layers/VisualsStack.svelte"
    import { changeLayer, changeLayers, getClips, getFade, getLiveLayers, getLiveVisuals, selectedLayer } from "./visuals"
    import { BLENDS, getMoodLayers, getOutLayers, LAYER_RANGES, LAYERS, placeClip, TINTS, type LayerRange } from "./visualsHelper"

    /** changes this mood, or what is live */
    export let mood: VisualMood | undefined = undefined
    export let draggedClip: VisualClip | undefined = undefined

    $: moodId = mood?.id || ""
    $: clips = getClips($visuals)
    $: layers = (mood ? getMoodLayers(mood) : getLiveLayers(getLiveVisuals($outputs))) as (VisualLayer | null)[]
    $: selected = layers[$selectedLayer]
    $: disabled = !mood && $outLocked

    const topFirst = Array.from({ length: LAYERS }, (_, i) => LAYERS - 1 - i)
    const ranges = Object.keys(LAYER_RANGES).filter((a) => a !== "opacity") as LayerRange[]
    const getClip = (layer: VisualLayer | null, clips: VisualClip[]) => clips.find((a) => a.id === layer?.clipId)
    const getValue = (layer: VisualLayer, key: LayerRange) => layer[key] ?? LAYER_RANGES[key][2]
    const translate = (id: string, _updater: any) => translateText(`visuals.${id}`)

    // PREVIEW (of a mood, as the screens show something else)

    let preview: OutVisuals | null = null
    $: updatePreview(mood, clips)
    function updatePreview(mood: VisualMood | undefined, clips: VisualClip[]) {
        const previous: (OutVisualsLayer | null)[] = preview?.layers || []
        preview = mood ? { layers: getOutLayers(getMoodLayers(mood), clips, previous, Date.now()), fade: Math.min(500, getFade() * 1000) } : null
    }

    // CHANGE

    // a slider can change more often than the screens can be updated
    let waiting: { moodId: string; index: number; settings: VisualLayerSettings } | null = null
    function slide(index: number, settings: VisualLayerSettings) {
        if (waiting && (waiting.index !== index || waiting.moodId !== moodId)) flush()
        if (waiting) {
            waiting.settings = { ...waiting.settings, ...settings }
            return
        }
        waiting = { moodId, index, settings }
        setTimeout(flush, 40)
    }
    function flush() {
        if (waiting) changeLayer(waiting.moodId, waiting.index, waiting.settings)
        waiting = null
    }

    function reset() {
        changeLayers(moodId, (layers) => layers.map((layer, i) => (layer && i === $selectedLayer ? { clipId: layer.clipId, blend: layer.blend } : layer)))
    }

    // space and the arrow keys should still change the slide after a click
    const blur = (e: Event) => (e.currentTarget as HTMLElement).blur()

    // DRAG: a clip into a layer, or a layer to another place

    let draggedLayer = -1
    let layerOver = -1
    function dragover(e: DragEvent, index: number) {
        if (disabled || (!draggedClip && draggedLayer < 0)) return
        e.preventDefault()
        layerOver = index
    }
    function drop(e: DragEvent, index: number) {
        layerOver = -1
        if (disabled || (!draggedClip && draggedLayer < 0)) return
        e.preventDefault()
        e.stopPropagation()

        const clip = draggedClip
        const from = draggedLayer
        draggedLayer = -1
        if (clip) changeLayers(moodId, (layers) => (layers[index]?.clipId === clip.id ? layers : placeClip(layers, clip, index)))
        else changeLayers(moodId, (layers) => layers.map((layer, i) => (i === index ? layers[from] : i === from ? layers[index] : layer)))
        selectedLayer.set(index)
    }

    const formatValue = (key: LayerRange, value: number) => (key === "hue" ? `${Math.round(value)}°` : key === "speed" || key === "zoom" ? `${Math.round(value * 100) / 100}×` : `${Math.round(value * 100)}%`)
</script>

<div class="panel" data-testid="layers">
    {#if mood}
        <div class="preview" data-testid="mood_preview"><VisualsStack data={preview} /></div>
    {/if}

    <div class="layers">
        {#each topFirst as index (index)}
            {@const layer = layers[index]}
            {@const clip = getClip(layer, clips)}
            <!-- svelte-ignore a11y-no-static-element-interactions -->
            <div class="layer" class:selected={$selectedLayer === index} class:over={layerOver === index} class:hidden={layer?.hidden} data-testid="layer_{index + 1}" on:dragover={(e) => dragover(e, index)} on:dragleave={() => (layerOver = -1)} on:drop={(e) => drop(e, index)}>
                <button
                    class="select"
                    aria-pressed={$selectedLayer === index}
                    draggable={!!layer && !disabled}
                    on:click={(e) => {
                        if (e.detail) blur(e)
                        selectedLayer.set(index)
                    }}
                    on:dragstart={(e) => {
                        draggedLayer = index
                        e.dataTransfer?.setData("text", String(index + 1))
                    }}
                    on:dragend={() => (draggedLayer = -1)}
                >
                    <span class="number">{index + 1}</span>
                    <span class="thumbnail">
                        {#if clip}
                            {#await loadThumbnail(clip.path, mediaSize.slideSize) then src}
                                <img src={encodeFilePath(src)} alt="" draggable="false" />
                            {/await}
                        {/if}
                    </span>
                    <span class="name">
                        {#if layer}{clip?.name || "—"}{:else}<T id="visuals.layer_empty" />{/if}
                    </span>
                </button>

                {#if layer}
                    <input class="opacity" type="range" min="0" max="1" step="0.01" value={layer.opacity ?? 1} {disabled} aria-label={translate("opacity", $dictionary)} data-title={translate("opacity", $dictionary)} on:input={(e) => slide(index, { opacity: Number(e.currentTarget.value) })} on:change={blur} />
                    <select
                        value={layer.blend || "normal"}
                        {disabled}
                        aria-label={translate("blend", $dictionary)}
                        data-title={translate("blend", $dictionary)}
                        on:change={(e) => {
                            changeLayer(moodId, index, { blend: BLENDS.find((a) => a === e.currentTarget.value) })
                            blur(e)
                        }}
                    >
                        {#each BLENDS as blend}
                            <option value={blend}>{translate(`blend_${blend}`, $dictionary)}</option>
                        {/each}
                    </select>
                    <MaterialButton title={layer.hidden ? "visuals.show_layer" : "visuals.hide_layer"} {disabled} on:click={() => changeLayer(moodId, index, { hidden: !layer.hidden })}>
                        <Icon id={layer.hidden ? "hide" : "eye"} white />
                    </MaterialButton>
                    <MaterialButton icon="clear" title="visuals.remove_layer" {disabled} on:click={() => changeLayers(moodId, (layers) => layers.map((layer, i) => (i === index ? null : layer)))} />
                {/if}
            </div>
        {/each}
    </div>

    <div class="settings" data-testid="layer_settings">
        {#if selected}
            {#key $selectedLayer + moodId}
                <div class="sliders">
                    {#each ranges as key}
                        <label>
                            <span>{translate(key, $dictionary)}</span>
                            <input type="range" min={LAYER_RANGES[key][0]} max={LAYER_RANGES[key][1]} step={key === "hue" ? 1 : 0.01} value={getValue(selected, key)} disabled={disabled || (key === "hue" && !!selected.tint)} on:input={(e) => slide($selectedLayer, { [key]: Number(e.currentTarget.value) })} on:change={blur} on:dblclick={() => changeLayer(moodId, $selectedLayer, { [key]: LAYER_RANGES[key][2] })} />
                            <span class="value">{formatValue(key, getValue(selected, key))}</span>
                        </label>
                    {/each}
                </div>
                <div class="row">
                    <span class="title">{translate("tint", $dictionary)}</span>
                    {#each ["", ...TINTS] as tint}
                        {@const title = tint === "" ? translate("tint_none", $dictionary) : tint === "#ffffff" ? translate("tint_white", $dictionary) : tint}
                        <button class="tint" class:none={!tint} class:bw={tint === "#ffffff"} class:active={(selected.tint || "") === tint} style={tint && tint !== "#ffffff" ? `background-color: ${tint};` : ""} aria-label={title} data-title={title} {disabled} on:click={() => changeLayer(moodId, $selectedLayer, { tint })} />
                    {/each}
                    <span class="space" />
                    <MaterialButton variant={selected.mirror ? "contained" : "outlined"} {disabled} on:click={() => changeLayer(moodId, $selectedLayer, { mirror: !selected?.mirror })} small><T id="visuals.mirror" /></MaterialButton>
                    <MaterialButton variant="outlined" {disabled} on:click={reset} small><T id="visuals.reset_layer" /></MaterialButton>
                </div>
            {/key}
        {:else}
            <p><T id={layers.some(Boolean) ? "visuals.layer_empty" : "visuals.layers_empty"} /></p>
        {/if}
    </div>
</div>

<style>
    .panel {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
    }

    .preview {
        position: relative;
        width: 276px;
        aspect-ratio: 16 / 9;
        align-self: flex-start;
        overflow: hidden;
        /* the layers are mixed with each other, and not the page */
        isolation: isolate;
        background-color: black;
        border-radius: 8px;
    }

    .layers {
        flex: 1 1 400px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }
    .layer {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 48px;
        padding-inline-end: 6px;
        background-color: var(--primary);
        border: 2px solid transparent;
        border-radius: 8px;
    }
    .layer.selected {
        border-color: var(--control);
    }
    .layer.over {
        background-color: var(--hover);
    }
    .layer.hidden .thumbnail img {
        opacity: 0.25;
    }

    .select {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        height: 100%;
        padding: 0 8px;
        font: inherit;
        color: var(--text);
        text-align: start;
        background: none;
        border: none;
        cursor: pointer;
    }
    .number {
        font-weight: bold;
    }
    .thumbnail {
        flex-shrink: 0;
        width: 62px;
        height: 35px;
        overflow: hidden;
        background-color: black;
        border-radius: 4px;
    }
    .thumbnail img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    input[type="range"] {
        min-width: 0;
        accent-color: var(--control);
    }
    input:disabled {
        opacity: 0.5;
    }
    .opacity {
        width: 90px;
    }
    select {
        padding: 6px;
        font: inherit;
        font-size: 0.9em;
        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }

    .settings {
        flex: 1 1 380px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 10px;
        min-width: 0;
        padding: 8px 12px;
        background-color: var(--primary);
        border-radius: 8px;
    }
    .settings p {
        text-align: center;
        white-space: normal;
    }
    .sliders {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px 18px;
    }
    label {
        display: grid;
        grid-template-columns: 6.6em 1fr 2.8em;
        align-items: center;
        gap: 6px;
        font-size: 0.9em;
    }
    .value {
        text-align: end;
        font-variant-numeric: tabular-nums;
    }
    .row {
        display: flex;
        align-items: center;
        gap: 7px;
    }
    .title {
        font-size: 0.9em;
    }
    .space {
        flex: 1;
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
