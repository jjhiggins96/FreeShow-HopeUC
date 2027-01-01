<script lang="ts">
    import { dictionary, outLocked, outputs, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { changeColumn, changeLayer, clearLayer, clearVisuals, getGrid, getLiveLayers, getLiveVisuals, getMaster, master, moveFader, playColumn, toggleBlack } from "./visuals"
    import { getColumnClip, getColumnName, getFlow, getLayerName } from "./visualsGrid"

    // Laid out like a small fader controller: a channel for each layer, and the columns as buttons below

    $: grid = getGrid($visuals)
    $: live = getLiveVisuals($outputs)
    $: liveLayers = getLiveLayers(live)
    $: columns = grid.columns.map((column, index) => ({ column, index, clip: getColumnClip(column, grid.layers, grid.clips) })).filter((a) => a.clip)
    $: ({ level, black } = getMaster(live, $master))

    const translate = (id: string, _updater: any) => translateText(`visuals.${id}`)
    const getLiveClip = (layerId: string, layers: typeof liveLayers) => layers.find((a) => a.id === layerId)?.clip || null

    $: blackTip = translate(getFlow($visuals) === "lyrics" ? "black_tip_lyrics" : "black_tip", $dictionary)

    // the names of the columns, also in the grid
    let renaming = false
    function stopRenaming(e: KeyboardEvent) {
        if (e.key === "Enter" || e.key === "Escape") renaming = false
    }

    // space and the arrow keys should still change the slide after a click
    function blur(e: Event) {
        if (!(e instanceof MouseEvent) || e.detail) (e.currentTarget as HTMLElement).blur()
    }
</script>

<div class="faders" data-testid="visuals_faders">
    <div class="channels">
        {#each grid.layers as layer, i (layer.id)}
            {@const clip = getLiveClip(layer.id, liveLayers)}
            {@const name = getLayerName(layer, grid.layers, translate("layer", $dictionary))}
            {@const value = layer.opacity ?? 1}
            <div class="channel" data-testid="channel_{i + 1}">
                <p data-title={name}>{name}</p>
                <div class="controls">
                    <div class="buttons">
                        <button class:on={layer.solo} disabled={$outLocked} aria-pressed={!!layer.solo} aria-label={translate("solo_layer", $dictionary)} data-title={translate("solo_layer", $dictionary)} on:click={(e) => (blur(e), changeLayer(layer.id, { solo: !layer.solo }))}>S</button>
                        <button class:on={layer.hidden} disabled={$outLocked} aria-pressed={!!layer.hidden} aria-label={translate("hide_layer", $dictionary)} data-title={translate("hide_layer", $dictionary)} on:click={(e) => (blur(e), changeLayer(layer.id, { hidden: !layer.hidden }))}>B</button>
                        <button disabled={$outLocked || !clip} aria-label={translate("clear_layer", $dictionary)} data-title={translate("clear_layer", $dictionary)} on:click={(e) => (blur(e), clearLayer(layer.id))}><Icon id="clear" white /></button>
                    </div>
                    <input type="range" min="0" max="1" step="0.01" style="--value: {value};" {value} disabled={$outLocked} aria-label={translate("fader", $dictionary)} on:input={(e) => moveFader(layer.id, Number(e.currentTarget.value))} on:change={blur} />
                </div>
                <span class="value">{Math.round(value * 100)}%</span>
            </div>
        {/each}

        <div class="channel master" data-testid="channel_master">
            <p>{translate("master", $dictionary)}</p>
            <div class="controls">
                <input type="range" min="0" max="1" step="0.01" style="--value: {level};" value={level} disabled={$outLocked} aria-label={translate("master", $dictionary)} on:input={(e) => moveFader("master", Number(e.currentTarget.value))} on:change={blur} />
            </div>
            <span class="value">{Math.round(level * 100)}%</span>
        </div>

        <div class="black">
            <button class:on={black === "fade"} aria-pressed={black === "fade"} disabled={$outLocked || (!live && !black)} data-title={blackTip} on:click={(e) => (blur(e), toggleBlack("fade"))}>{translate("fade_to_black", $dictionary)}</button>
            <button class:on={black === "cut"} aria-pressed={black === "cut"} disabled={$outLocked || (!live && !black)} data-title={blackTip} on:click={(e) => (blur(e), toggleBlack("cut"))}>{translate("blackout", $dictionary)}</button>
            <button disabled={$outLocked || !live} on:click={(e) => (blur(e), clearVisuals())}>{translate("fade_out", $dictionary)}</button>
        </div>
    </div>

    <div class="heading">
        <MaterialButton icon={renaming ? "check" : "edit"} variant={renaming ? "contained" : "outlined"} small on:click={() => (renaming = !renaming)}>
            {#key renaming}<T id={renaming ? "visuals.done" : "visuals.rename_buttons"} />{/key}
        </MaterialButton>
    </div>
    <div class="columns">
        {#each columns as { column, index, clip } (column.id)}
            {@const isLive = !!live && !live.covered && live.moodId === column.id}
            {#if renaming}
                <label class="rename"><span class="number">{index + 1}</span><input type="text" aria-label="{translate('name', $dictionary)} {index + 1}" value={column.name} placeholder={clip?.name} on:input={(e) => changeColumn(column.id, { name: e.currentTarget.value })} on:keydown={stopRenaming} /></label>
            {:else}
                <button class:on={isLive} class:mood={column.isMood} style={column.isMood ? `--color: ${column.color};` : ""} aria-pressed={isLive} disabled={$outLocked} data-title={getColumnName(column, index, translate("column", $dictionary))} on:click={(e) => (blur(e), playColumn(column.id))}><span class="number">{index + 1}</span><span class="name">{column.name || clip?.name}</span></button>
            {/if}
        {/each}
    </div>
</div>

<style>
    .faders {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 12px;
        background-color: var(--primary-darkest);
        border-radius: 10px;
    }

    button {
        min-width: 0;
        padding: 4px 8px;
        overflow: hidden;
        text-overflow: ellipsis;
        font: inherit;
        font-weight: bold;
        color: var(--text);
        background-color: var(--primary-lighter);
        border: none;
        border-radius: 5px;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background-color: var(--hover);
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
    /* the same orange as a live slide */
    button.on,
    button.on:hover:not(:disabled) {
        color: black;
        background-color: #ff8a1f;
    }

    /* CHANNELS */

    .channels {
        display: flex;
        gap: 8px;
        overflow-x: auto;
    }
    .channel {
        flex: 1 0 96px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 150px;
        padding: 8px;
        background-color: var(--primary);
        border-radius: 8px;
    }
    .channel p {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: bold;
        text-align: center;
    }
    .controls {
        flex: 1;
        display: flex;
        justify-content: center;
        gap: 10px;
        min-height: 170px;
    }
    .buttons {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-width: 50px;
    }
    .buttons button {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .value {
        text-align: center;
        font-size: 0.9em;
        font-variant-numeric: tabular-nums;
    }
    .master {
        margin-inline-start: 8px;
        border: 1px solid white;
    }

    input[type="range"] {
        appearance: none;
        writing-mode: vertical-lr;
        direction: rtl;
        flex: 0 0 40px;
        width: 40px;
        height: auto;
        margin: 0;
        background: linear-gradient(to top, var(--control) calc(var(--value) * 100%), black 0) center / 6px 100% no-repeat;
        cursor: pointer;
    }
    input::-webkit-slider-thumb {
        appearance: none;
        width: 40px;
        height: 22px;
        background: linear-gradient(to bottom, #cfcfcf 45%, black 45% 55%, #cfcfcf 55%);
        border-radius: 4px;
        box-shadow: 0 2px 5px rgb(0 0 0 / 0.7);
    }
    input:focus-visible {
        outline: 2px solid white;
    }

    .black {
        flex: 1 0 130px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 190px;
    }
    .black button {
        flex: 1;
        white-space: normal;
    }

    /* COLUMNS */

    .columns {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
        gap: 8px;
    }
    .heading {
        display: flex;
        justify-content: flex-end;
    }
    .number {
        flex-shrink: 0;
        min-width: 1.7em;
        padding: 2px 4px;
        font-size: 0.85em;
        font-weight: bold;
        text-align: center;
        font-variant-numeric: tabular-nums;
        color: white;
        background-color: black;
        border-radius: 4px;
    }
    .name {
        font-size: 0.9em;
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .rename {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 54px;
        padding: 4px 8px;
        background-color: var(--primary-lighter);
        border-radius: 5px;
    }
    .rename input {
        flex: 1;
        min-width: 0;
        padding: 6px;
        font: inherit;
        font-weight: bold;
        color: white;
        background-color: black;
        border: 1px solid var(--control);
        border-radius: 4px;
    }
    .columns button {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 54px;
        line-height: 1.15;
        white-space: normal;
        border-bottom: 5px solid transparent;
    }
    .columns button.mood {
        border-bottom-color: var(--color);
    }
</style>
