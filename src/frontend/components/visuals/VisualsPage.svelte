<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../IPC/main"
    import { activePopup, dictionary, disabledServers, maxConnections, outLocked, outputs, popupData, ports, serverData, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import { confirmCustom } from "../../utils/popup"
    import { imageExtensions, videoExtensions } from "../../values/extensions"
    import { addToMediaBin, dropFilesInMediaBin, mediaBinUpdated } from "../drawer/media/mediaBin"
    import Icon from "../helpers/Icon.svelte"
    import { encodeFilePath, getFileName, loadThumbnail, mediaSize } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import ClipSettings from "./ClipSettings.svelte"
    import SlidesTile from "./SlidesTile.svelte"
    import { addClips, addReadyMade, clearVisuals, draggedMedia, getClips, getFade, getLiveLayers, getLiveVisuals, getMaster, master, putInCell, removeClip, repairClips, saveLive, selectedCell, setFade, showVisuals, visualsTab } from "./visuals"
    import type { Cell } from "./visualsGrid"
    import VisualsFaders from "./VisualsFaders.svelte"
    import VisualsGrid from "./VisualsGrid.svelte"
    import { isDark, isSlides, MAX_FADE, SLIDES_CLIP } from "./visualsHelper"

    const PICKER_ID = "visuals"

    $: clips = getClips($visuals)
    $: libraries = [
        { id: "inputs", items: [SLIDES_CLIP] },
        { id: "clips", items: clips.filter((a) => !a.isEffect) },
        { id: "effects", items: clips.filter((a) => a.isEffect) }
    ]
    $: fade = getFade($visuals)
    $: live = getLiveVisuals($outputs)

    let grid: VisualsGrid
    let editing = false

    // what is live, then choose a name
    function save() {
        grid.editColumn(saveLive())
    }

    // LIBRARY

    function clickClip(e: MouseEvent, id: string) {
        // space and the arrow keys should still change the slide after a click
        if (e.detail) (e.currentTarget as HTMLElement).blur()
        if ($selectedCell) putInCell($selectedCell, [id])
    }

    async function deleteClip(id: string) {
        if (await confirmCustom(translateText("visuals.remove_clip_confirm", $dictionary))) removeClip(id)
    }

    let adding = false
    async function readyMade() {
        adding = true
        await addReadyMade()
        adding = false
    }

    // the files can still be moved or deleted outside of the app
    let missing: string[] = []
    $: if ($mediaBinUpdated >= 0) findMissing()
    async function findMissing() {
        missing = (await repairClips()).map((a) => a.name)
    }

    // files are copied into the media bin, so they stay when the original is moved
    let pickingEffects = false
    function pickClips(isEffect: boolean) {
        pickingEffects = isEffect
        sendMain(Main.OPEN_FILE, { channel: "MEDIA", id: PICKER_ID, filter: { name: "Media files", extensions: [...videoExtensions, ...imageExtensions] }, multiple: true })
    }
    const pickListener = receiveToMain(ToMain.OPEN_FILE2, async (data) => {
        if (data.channel !== "MEDIA" || data.id !== PICKER_ID || !data.files?.length) return
        const files = data.files.map((path) => ({ name: getFileName(path), path }))
        addClips(await addToMediaBin(files, false), pickingEffects)
    })
    onDestroy(() => destroyMain(pickListener))

    async function dropFiles(files: File[], cell?: Cell) {
        const ids = addClips(await dropFilesInMediaBin(files, false))
        if (cell && ids.length) putInCell(cell, ids)
    }

    // IPAD & PHONE

    async function openDevices() {
        const ip = ((await requestMain(Main.IP)) || ["localhost"])[0]

        if ($disabledServers.remote === true) {
            disabledServers.update((a) => ({ ...a, remote: false }))
            sendMain(Main.START, { ports: $ports, max: $maxConnections, disabled: $disabledServers, data: $serverData })
        }

        popupData.set({ ip, id: "remote", page: "/visuals" })
        activePopup.set("connect")
    }

    // DRAG

    let fileOver = false
    let draggedClip = ""

    const isFileDrag = (e: DragEvent) => !draggedClip && !$draggedMedia && !!e.dataTransfer?.types.includes("Files")

    function dragover(e: DragEvent) {
        if (!isFileDrag(e)) return
        e.preventDefault()
        e.dataTransfer!.dropEffect = "copy"
        fileOver = true
    }
    function dragleave(e: DragEvent) {
        if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) return
        fileOver = false
    }
    function drop(e: DragEvent) {
        if (!isFileDrag(e)) return
        e.preventDefault()
        e.stopPropagation()
        fileOver = false
        dropFiles([...e.dataTransfer!.files])
    }

    let hovered = ""

    const tabs = ["clips", "faders"] as const
</script>

<div class="page" data-testid="visuals_page" on:dragover={dragover} on:dragleave={dragleave} on:drop={drop}>
    <div class="header">
        <label>
            <T id="visuals.crossfade" />
            <input type="range" min="0" max={MAX_FADE} step="0.5" value={fade} on:input={(e) => setFade(Number(e.currentTarget.value))} on:change={(e) => e.currentTarget.blur()} />
            <span class="seconds">{fade}{translateText("visuals.seconds", $dictionary)}</span>
        </label>
        {#if isDark(getMaster(live, $master))}
            <button class="dark" disabled={$outLocked} on:click={showVisuals}><T id="visuals.bring_back" /></button>
        {:else}
            <MaterialButton icon="add" variant="outlined" disabled={!getLiveLayers(live).length} on:click={save}><T id="visuals.save_live" /></MaterialButton>
        {/if}
        <MaterialButton icon={editing ? "check" : "edit"} variant={editing ? "contained" : "outlined"} on:click={() => (editing = !editing)}>
            {#key editing}<T id={editing ? "visuals.done" : "visuals.edit_grid"} />{/key}
        </MaterialButton>
        <MaterialButton icon="connection" variant="outlined" on:click={openDevices}><T id="visuals.devices" /></MaterialButton>
        <MaterialButton icon="clear" variant="outlined" disabled={$outLocked || !live} on:click={clearVisuals}><T id="visuals.fade_out" /></MaterialButton>
    </div>

    <div class="scroll">
        {#if !$visuals.readyMadeGrid}
            <div class="start">
                <Icon id="visuals" size={2} white />
                <p><T id="visuals.empty" /></p>
                <MaterialButton icon="add" variant="contained" disabled={adding} on:click={readyMade}>
                    {#key adding}<T id={adding ? "visuals.adding" : "visuals.ready_made"} />{/key}
                </MaterialButton>
            </div>
        {/if}

        {#if missing.length}
            <div class="start" data-testid="missing_clips">
                <Icon id="warning" size={1.6} white />
                <p><T id="visuals.missing_clips" /> {missing.join(", ")}</p>
                <MaterialButton icon="refresh" variant="outlined" on:click={findMissing}><T id="visuals.look_again" /></MaterialButton>
            </div>
        {/if}

        <VisualsGrid bind:this={grid} bind:editing {draggedClip} on:files={(e) => dropFiles(e.detail.files, e.detail.cell)} />

        <div class="tabs" role="tablist">
            {#each tabs as id}
                <button role="tab" class:active={$visualsTab === id} aria-selected={$visualsTab === id} on:click={() => visualsTab.set(id)}><T id="visuals.{id}" /></button>
            {/each}
        </div>

        {#if $visualsTab === "faders"}
            <VisualsFaders />
        {:else}
            <ClipSettings />

            {#each libraries as { id, items } (id)}
                <div class="heading">
                    <h3><T id="visuals.{id}" /></h3>
                    {#if id !== "inputs"}
                        <MaterialButton icon="add" variant="outlined" on:click={() => pickClips(id === "effects")} small><T id="visuals.add_{id}" /></MaterialButton>
                    {/if}
                </div>
                <div class="clips" data-testid={id}>
                    {#each items as clip (clip.id)}
                        <div class="clip">
                            <button
                                class="play"
                                draggable="true"
                                data-title={clip.name}
                                on:click={(e) => clickClip(e, clip.id)}
                                on:mouseenter={() => (hovered = clip.id)}
                                on:mouseleave={() => (hovered = "")}
                                on:dragstart={(e) => {
                                    draggedClip = clip.id
                                    e.dataTransfer?.setData("text", clip.name)
                                }}
                                on:dragend={() => (draggedClip = "")}
                            >
                                {#if isSlides(clip)}
                                    <SlidesTile />
                                {:else}
                                    {#await loadThumbnail(clip.path, mediaSize.slideSize) then src}
                                        <img src={encodeFilePath(src)} alt="" draggable="false" />
                                    {/await}
                                {/if}
                                {#if hovered === clip.id && clip.type === "video"}
                                    <video src={encodeFilePath(clip.path)} muted loop autoplay />
                                {/if}
                            </button>
                            <p>{clip.name}</p>
                            {#if editing && !isSlides(clip)}
                                <div class="remove"><MaterialButton icon="delete" title="visuals.remove_clip" on:click={() => deleteClip(clip.id)} /></div>
                            {/if}
                        </div>
                    {/each}
                </div>
            {/each}
        {/if}
    </div>

    {#if fileOver}
        <div class="overlay"><Icon id="import" size={3} white /><T id="visuals.drop" /></div>
    {/if}
</div>

<style>
    .page {
        display: flex;
        flex-direction: column;
        position: relative;
        height: 100%;
        color: var(--text);
    }

    .header {
        display: flex;
        align-items: center;
        gap: 16px;
        min-height: 50px;
        padding: 8px 15px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    label {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 8px;
    }
    input[type="range"] {
        width: 120px;
        accent-color: var(--control);
    }
    .seconds {
        width: 2.6em;
        font-variant-numeric: tabular-nums;
    }

    .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 15px 20px;
    }
    .dark,
    .tabs button {
        padding: 7px 18px;
        font: inherit;
        font-weight: bold;
        color: var(--text);
        background: none;
        border: none;
        border-radius: 6px;
        cursor: pointer;
    }
    .dark {
        min-height: 40px;
        white-space: nowrap;
        color: black;
        background-color: #ff8a1f;
    }
    .tabs {
        display: flex;
        gap: 3px;
        width: max-content;
        margin: 12px 0 8px;
        padding: 3px;
        background-color: var(--primary);
        border-radius: 8px;
    }
    .tabs button:hover {
        background-color: var(--hover);
    }
    .tabs button.active {
        color: white;
        background-color: var(--control);
    }
    .heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 0 8px;
    }
    h3 {
        color: var(--text);
    }

    button.play {
        cursor: pointer;
    }

    .start {
        display: flex;
        align-items: center;
        gap: 14px;
        margin-bottom: 12px;
        padding: 10px 16px;
        border: 2px dashed var(--primary-lighter);
        border-radius: 10px;
    }
    .start p {
        flex: 1;
        white-space: normal;
    }

    .clips {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
        gap: 10px;
    }
    .clip {
        position: relative;
        overflow: hidden;
        background-color: var(--primary);
        border-radius: 6px;
    }
    .play {
        position: relative;
        display: block;
        width: 100%;
        padding: 0;
        aspect-ratio: 16 / 9;
        background-color: black;
        border: none;
    }
    .play img,
    .play video {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .clip p {
        padding: 5px 8px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.9em;
    }
    .remove {
        position: absolute;
        top: 4px;
        inset-inline-end: 4px;
        background-color: rgb(0 0 0 / 0.65);
        border-radius: 4px;
    }

    .overlay {
        pointer-events: none;
        position: absolute;
        inset: 6px;
        z-index: 100;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        font-size: 1.2em;
        font-weight: bold;
        color: white;
        background-color: rgb(0 0 0 / 0.93);
        border: 2px dashed var(--control);
        border-radius: 10px;
    }
</style>
