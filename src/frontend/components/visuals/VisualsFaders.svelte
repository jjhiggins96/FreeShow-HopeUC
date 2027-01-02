<script lang="ts">
    import { dictionary, outLocked, outputs, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { changeColumn, changeLayer, clearLayer, clearVisuals, getFlow, getGrid, getLiveLayers, getLiveVisuals, getMaster, master, moveFader, playColumn, toggleBlack } from "./visuals"
    import { getColumnClip, getColumnName, getLayerName } from "./visualsGrid"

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
            {@const name = getLayerName(layer, i, translate("layer", $dictionary))}
            {@const value = layer.opacity ?? 1}
            <div class="channel" data-testid="channel_{i + 1}">
                <p data-title={name}>{name}</p>
                <div class="controls">
                    <div class="buttons">
                        <button class="solo" class:on={layer.solo} disabled={$outLocked} aria-pressed={!!layer.solo} aria-label={translate("solo_layer", $dictionary)} data-title={translate("solo_layer", $dictionary)} on:click={(e) => (blur(e), changeLayer(layer.id, { solo: !layer.solo }))}>S</button>
                        <button class="hide" class:on={layer.hidden} disabled={$outLocked} aria-pressed={!!layer.hidden} aria-label={translate("hide_layer", $dictionary)} data-title={translate("hide_layer", $dictionary)} on:click={(e) => (blur(e), changeLayer(layer.id, { hidden: !layer.hidden }))}>B</button>
                        <button disabled={$outLocked || !clip} aria-label={translate("clear_layer", $dictionary)} data-title={translate("clear_layer", $dictionary)} on:click={(e) => (blur(e), clearLayer(layer.id))}><Icon id="clear" white /></button>
                    </div>
                    <div class="rail" style="--value: {value};"><input type="range" min="0" max="1" step="0.01" {value} disabled={$outLocked} aria-label={translate("fader", $dictionary)} on:input={(e) => moveFader(layer.id, Number(e.currentTarget.value))} on:change={blur} /></div>
                </div>
                <span class="value">{Math.round(value * 100)}%</span>
            </div>
        {/each}

        <div class="channel master" data-testid="channel_master">
            <p>{translate("master", $dictionary)}</p>
            <div class="controls">
                <div class="rail" style="--value: {level};"><input type="range" min="0" max="1" step="0.01" value={level} disabled={$outLocked} aria-label={translate("master", $dictionary)} on:input={(e) => moveFader("master", Number(e.currentTarget.value))} on:change={blur} /></div>
            </div>
            <span class="value">{Math.round(level * 100)}%</span>
        </div>

        <div class="black">
            <button class:on={black === "fade"} aria-pressed={black === "fade"} disabled={$outLocked || (!live && !black)} data-title={blackTip} on:click={(e) => (blur(e), toggleBlack("fade"))}><span class="light"></span>{translate("fade_to_black", $dictionary)}</button>
            <button class:on={black === "cut"} aria-pressed={black === "cut"} disabled={$outLocked || (!live && !black)} data-title={blackTip} on:click={(e) => (blur(e), toggleBlack("cut"))}><span class="light"></span>{translate("blackout", $dictionary)}</button>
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
        --line: rgb(255 255 255 / 0.09);
        --key: #2b2b2b;
        --orange: #ff8a1f;

        display: flex;
        flex-direction: column;
        overflow: hidden;
        background-color: #171717;
        border: 1px solid var(--line);
        border-radius: 8px;
    }

    button {
        min-width: 0;
        padding: 0 8px;
        overflow: hidden;
        text-overflow: ellipsis;
        font: inherit;
        font-size: 0.85em;
        font-weight: 600;
        color: var(--text);
        background-color: var(--key);
        border: 1px solid var(--line);
        border-radius: 4px;
        cursor: pointer;
        transition: background-color 0.1s;
    }
    button:hover:not(:disabled) {
        background-color: #383838;
    }
    button:active:not(:disabled) {
        background-color: #202020;
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
    /* the same orange as a live slide */
    button.on,
    button.on:hover:not(:disabled) {
        color: black;
        background-color: var(--orange);
        border-color: transparent;
    }
    /* like on a mixing desk */
    button.solo.on,
    button.solo.on:hover:not(:disabled) {
        background-color: #ffcc33;
    }
    button.hide.on,
    button.hide.on:hover:not(:disabled) {
        color: white;
        background-color: #d93a3a;
    }

    /* CHANNELS */

    .channels {
        display: flex;
        overflow-x: auto;
        border-bottom: 1px solid var(--line);
    }
    .channel {
        flex: 1 0 92px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 10px;
        border-inline-end: 1px solid var(--line);
    }
    .channel p {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.85em;
        font-weight: 600;
        text-align: center;
    }
    .controls {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        min-height: 190px;
    }
    .buttons {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .buttons button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        padding: 0;
    }
    .value {
        align-self: center;
        min-width: 4.2em;
        padding: 2px 6px;
        font-size: 0.8em;
        text-align: center;
        font-variant-numeric: tabular-nums;
        background-color: black;
        border-radius: 3px;
    }
    .master {
        background-color: #202020;
    }

    /* FADER */

    .rail {
        --cap: 36px;
        position: relative;
        align-self: stretch;
        flex: 0 0 48px;
    }
    /* the scale: every 10%, as far as the middle of the cap goes */
    .rail::before {
        content: "";
        position: absolute;
        inset: calc(var(--cap) / 2) 2px;
        background: repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.28) 0 1px, transparent 1px calc((100% - 1px) / 10));
        mask: linear-gradient(to right, black 8px, transparent 0 calc(100% - 8px), black 0);
    }
    .rail input {
        appearance: none;
        writing-mode: vertical-lr;
        direction: rtl;
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        background: linear-gradient(to top, var(--fill, var(--control)) calc(var(--cap) / 2 + var(--value) * (100% - var(--cap))), black 0) center / 4px 100% no-repeat;
        cursor: pointer;
    }
    .master .rail {
        --fill: white;
    }
    .rail input::-webkit-slider-thumb {
        appearance: none;
        width: 26px;
        height: var(--cap);
        /* a white line in the middle, and a light edge on top */
        background:
            linear-gradient(white, white) center / 100% 2px no-repeat,
            linear-gradient(to bottom, #858585, #5c5c5c 12%, #474747 48%, #3a3a3a 52%, #4d4d4d 90%, #2c2c2c);
        border: 1px solid black;
        border-radius: 4px;
        box-shadow: 0 3px 6px rgb(0 0 0 / 0.6);
    }
    .rail input:hover:not(:disabled)::-webkit-slider-thumb {
        filter: brightness(1.15);
    }
    .rail input:focus-visible {
        outline: 1px solid white;
        border-radius: 4px;
    }

    .black {
        flex: 1.3 0 132px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
    }
    .black button {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        white-space: normal;
    }
    /* lights up while it's black */
    .light {
        flex-shrink: 0;
        width: 7px;
        height: 7px;
        background-color: black;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.25);
    }
    .on .light {
        background-color: white;
    }

    /* COLUMNS */

    .heading {
        display: flex;
        justify-content: flex-end;
        padding: 8px 10px 0;
    }
    .columns {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
        gap: 6px;
        padding: 8px 10px 10px;
    }
    .columns button,
    .rename {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 40px;
        padding: 0 10px 0 0;
        text-align: start;
        background-color: var(--key);
        border: 1px solid var(--line);
        border-radius: 4px;
    }
    .columns button:hover:not(:disabled) {
        background-color: #383838;
    }
    .columns button.on,
    .columns button.on:hover:not(:disabled) {
        background-color: var(--orange);
    }
    /* the color of a mood on its edge */
    .columns button.mood {
        box-shadow: inset 4px 0 0 var(--color);
    }
    .number {
        flex-shrink: 0;
        width: 34px;
        padding-inline-start: 4px;
        font-size: 0.85rem;
        font-weight: 600;
        text-align: center;
        font-variant-numeric: tabular-nums;
        border-inline-end: 1px solid var(--line);
    }
    .on .number {
        border-color: rgb(0 0 0 / 0.25);
    }
    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .rename {
        padding-inline-end: 4px;
    }
    .rename input {
        flex: 1;
        min-width: 0;
        height: 30px;
        padding: 0 7px;
        font: inherit;
        font-size: 0.85em;
        font-weight: 600;
        color: white;
        background-color: black;
        border: 1px solid var(--control);
        border-radius: 3px;
    }
</style>
