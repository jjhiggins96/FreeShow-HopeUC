<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import type { VisualClip, VisualMood } from "../../../types/Visuals"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../IPC/main"
    import { activePopup, dictionary, disabledServers, maxConnections, outLocked, outputs, popupData, ports, serverData, visuals } from "../../stores"
    import { translateText } from "../../utils/language"
    import { confirmCustom } from "../../utils/popup"
    import { imageExtensions, videoExtensions } from "../../values/extensions"
    import { addToMediaBin, dropFilesInMediaBin } from "../drawer/media/mediaBin"
    import Icon from "../helpers/Icon.svelte"
    import { encodeFilePath, getFileName, loadThumbnail, mediaSize } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { addClips, addMood, addReadyMade, changeLayers, clearVisuals, getClips, getFade, getLiveLayers, getLiveVisuals, getMoodClip, getMoods, playClip, playMood, removeClip, removeMood, saveAsMood, selectedLayer, setFade, updateMood } from "./visuals"
    import LayersPanel from "./LayersPanel.svelte"
    import { getMoodLayers, MAX_FADE, MOOD_COLORS, placeClip } from "./visualsHelper"

    const PICKER_ID = "visuals"

    $: clips = getClips($visuals)
    $: moods = getMoods($visuals)
    $: fade = getFade($visuals)
    $: live = getLiveVisuals($outputs)
    $: isLive = !!live && !live.covered

    $: backgrounds = clips.filter((a) => !a.isEffect)
    $: effects = clips.filter((a) => a.isEffect)

    // SET UP: clicking changes the moods, and nothing on the screens

    let setup = false
    let selectedId = ""
    $: selected = setup ? moods.find((a) => a.id === selectedId) : undefined
    $: usedClips = (selected ? getMoodLayers(selected) : setup ? [] : getLiveLayers(live)).map((a) => a?.clipId)

    function toggleSetup() {
        setup = !setup
        selectedId = setup ? moods[0]?.id || "" : ""
    }

    // space and the arrow keys should still change the slide after a click
    function blur(e: MouseEvent) {
        if (e.detail) (e.currentTarget as HTMLElement).blur()
    }

    function clickMood(e: MouseEvent, mood: VisualMood) {
        blur(e)
        if (setup) selectedId = mood.id
        else if (getMoodClip(mood, clips)) playMood(mood)
        else {
            // straight to choosing one
            setup = true
            selectedId = mood.id
        }
    }

    function clickClip(e: MouseEvent, clip: VisualClip) {
        blur(e)
        if (!setup) playClip(clip)
        else if (selected) changeLayers(selected.id, (layers) => placeClip(layers, clip, $selectedLayer))
    }

    function newMood() {
        setup = true
        selectedId = addMood(translateText("visuals.new_mood", $dictionary))
    }

    // what is live, then choose a name
    async function saveMood() {
        const id = saveAsMood(translateText("visuals.new_mood", $dictionary))
        setup = true
        selectedId = id
        await tick()
        nameInput?.select()
    }
    let nameInput: HTMLInputElement | undefined

    async function deleteMood() {
        const id = selectedId
        if (await confirmCustom(translateText("visuals.remove_mood_confirm", $dictionary))) removeMood(id)
    }

    async function deleteClip(id: string) {
        if (await confirmCustom(translateText("visuals.remove_clip_confirm", $dictionary))) removeClip(id)
    }

    // ADD CLIPS (copied into the media bin, so they can't go missing)

    let adding = false
    async function readyMade() {
        adding = true
        await addReadyMade()
        adding = false
    }

    let pickingEffects = false
    function pickClips(isEffect = false) {
        pickingEffects = isEffect
        sendMain(Main.OPEN_FILE, { channel: "MEDIA", id: PICKER_ID, filter: { name: "Media files", extensions: [...videoExtensions, ...imageExtensions] }, multiple: true })
    }
    const pickListener = receiveToMain(ToMain.OPEN_FILE2, async (data) => {
        if (data.channel !== "MEDIA" || data.id !== PICKER_ID || !data.files?.length) return
        addClips(
            await addToMediaBin(
                data.files.map((path) => ({ name: getFileName(path), path })),
                false
            ),
            pickingEffects
        )
    })
    onDestroy(() => destroyMain(pickListener))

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
    let moodOver = ""

    const isFileDrag = (e: DragEvent) => !draggedClip && !!e.dataTransfer?.types.includes("Files")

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
    async function drop(e: DragEvent) {
        fileOver = false
        if (!isFileDrag(e)) return
        e.preventDefault()
        e.stopPropagation()
        addClips(await dropFilesInMediaBin([...e.dataTransfer!.files], false))
    }

    function dropOnMood(e: DragEvent, id: string) {
        moodOver = ""
        if (!draggedClip) return
        e.preventDefault()
        const clip = clips.find((a) => a.id === draggedClip)
        if (clip) changeLayers(id, (layers) => placeClip(layers, clip, 0))
        draggedClip = ""
    }

    let hovered = ""
</script>

<div class="page" data-testid="visuals_page" on:dragover={dragover} on:dragleave={dragleave} on:drop|capture={drop}>
    <div class="header">
        <h2><T id="menu.visuals" /></h2>
        <label>
            <T id="visuals.crossfade" />
            <input type="range" min="0" max={MAX_FADE} step="0.5" value={fade} on:input={(e) => setFade(Number(e.currentTarget.value))} on:change={(e) => e.currentTarget.blur()} />
            <span class="seconds">{fade}{translateText("visuals.seconds", $dictionary)}</span>
        </label>
        <MaterialButton icon="connection" variant="outlined" on:click={openDevices}><T id="visuals.devices" /></MaterialButton>
        <MaterialButton icon="clear" variant="outlined" disabled={$outLocked || !live} on:click={clearVisuals}><T id="visuals.fade_out" /></MaterialButton>
    </div>

    <div class="scroll">
        <div class="heading">
            <h3><T id="visuals.moods" /></h3>
            <MaterialButton icon={setup ? "check" : "edit"} variant={setup ? "contained" : "outlined"} on:click={toggleSetup} small>
                {#key setup}<T id={setup ? "visuals.done" : "visuals.setup"} />{/key}
            </MaterialButton>
        </div>

        <div class="moods" data-testid="moods">
            {#each moods as mood (mood.id)}
                {@const clip = getMoodClip(mood, clips)}
                <button
                    class="mood"
                    class:live={!setup && isLive && live?.moodId === mood.id}
                    class:selected={selected?.id === mood.id}
                    class:over={moodOver === mood.id}
                    style="--color: {mood.color};"
                    disabled={$outLocked && !setup}
                    on:click={(e) => clickMood(e, mood)}
                    on:dragover={(e) => {
                        if (!draggedClip) return
                        e.preventDefault()
                        moodOver = mood.id
                    }}
                    on:dragleave={() => (moodOver = "")}
                    on:drop={(e) => dropOnMood(e, mood.id)}
                >
                    {#if clip}
                        {#await loadThumbnail(clip.path, mediaSize.slideSize) then src}
                            <img src={encodeFilePath(src)} alt="" draggable="false" />
                        {/await}
                    {/if}
                    <span class="name">{mood.name || "—"}</span>
                    {#if !clip}<span class="none"><T id="visuals.no_clip" /></span>{/if}
                </button>
            {/each}
            {#if setup}
                <button class="mood new" on:click={newMood}><Icon id="add" size={1.4} white /><T id="visuals.new_mood" /></button>
            {/if}
        </div>

        {#if setup}
            <div class="setup" data-testid="mood_setup">
                {#if selected}
                    <input bind:this={nameInput} class="moodName edit" type="text" aria-label={translateText("visuals.mood_name", $dictionary)} value={selected.name} on:input={(e) => updateMood(selectedId, { name: e.currentTarget.value })} />
                    <div class="colors">
                        {#each MOOD_COLORS as color}
                            <button class="color" class:active={selected.color === color} style="background-color: {color};" aria-label={color} on:click={() => updateMood(selectedId, { color })} />
                        {/each}
                    </div>
                    <p><T id="visuals.choose_clip" /></p>
                    <MaterialButton icon="delete" title="visuals.remove_mood" on:click={deleteMood} />
                {:else}
                    <p><T id="visuals.choose_mood" /></p>
                {/if}
            </div>
        {/if}

        {#if clips.length && (!setup || selected)}
            <div class="heading">
                <h3><T id="visuals.layers" /></h3>
                {#if !setup}
                    <MaterialButton icon="add" variant="outlined" disabled={!usedClips.some(Boolean)} on:click={saveMood} small><T id="visuals.save_mood" /></MaterialButton>
                {/if}
            </div>
            <LayersPanel mood={selected} draggedClip={clips.find((a) => a.id === draggedClip)} />
        {/if}

        {#each [{ id: "effects", items: effects }, { id: "clips", items: backgrounds }] as { id, items } (id)}
            {#if id === "clips" || items.length}
                <div class="heading">
                    <h3><T id="visuals.{id}" /></h3>
                    <div class="buttons">
                        {#if id === "clips" && clips.length && (setup || !$visuals.readyMade)}
                            <MaterialButton icon="visuals" variant="outlined" disabled={adding} on:click={readyMade} small><T id="visuals.ready_made" /></MaterialButton>
                        {/if}
                        {#if id === "clips" || setup}
                            <MaterialButton icon="add" variant="outlined" on:click={() => pickClips(id === "effects")} small><T id="visuals.add_{id}" /></MaterialButton>
                        {/if}
                    </div>
                </div>
            {/if}

            {#if items.length}
                <div class="clips" class:small={id === "effects"} data-testid={id}>
                    {#each items as clip (clip.id)}
                        <div class="clip" class:live={!setup && usedClips.includes(clip.id)} class:selected={setup && usedClips.includes(clip.id)}>
                            <button
                                class="play"
                                draggable="true"
                                disabled={$outLocked && !setup}
                                data-title={clip.name}
                                on:click={(e) => clickClip(e, clip)}
                                on:mouseenter={() => (hovered = clip.id)}
                                on:mouseleave={() => (hovered = "")}
                                on:dragstart={(e) => {
                                    draggedClip = clip.id
                                    e.dataTransfer?.setData("text", clip.name)
                                }}
                                on:dragend={() => (draggedClip = "")}
                            >
                                {#await loadThumbnail(clip.path, mediaSize.slideSize) then src}
                                    <img src={encodeFilePath(src)} alt="" draggable="false" />
                                {/await}
                                {#if hovered === clip.id && clip.type === "video"}
                                    <video src={encodeFilePath(clip.path)} muted loop autoplay />
                                {/if}
                            </button>
                            <p>{clip.name}</p>
                            {#if setup}
                                <div class="remove"><MaterialButton icon="delete" title="visuals.remove_clip" on:click={() => deleteClip(clip.id)} /></div>
                            {/if}
                        </div>
                    {/each}
                </div>
            {/if}
        {/each}

        {#if !clips.length}
            <div class="empty">
                <Icon id="visuals" size={3} white />
                <MaterialButton icon="add" variant="contained" disabled={adding} on:click={readyMade}>
                    {#key adding}<T id={adding ? "visuals.adding" : "visuals.ready_made"} />{/key}
                </MaterialButton>
                <T id="visuals.empty" />
            </div>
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
    h2 {
        flex: 1;
        color: var(--text);
        font-size: 1.4em;
    }
    label {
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
        padding: 0 15px 20px;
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

    button.mood,
    button.play,
    button.color {
        font: inherit;
        color: inherit;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .moods {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 10px;
    }
    .mood {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 92px;
        padding: 0;
        overflow: hidden;
        background-color: var(--primary);
        border: 1px solid var(--primary-lighter);
        border-bottom: 6px solid var(--color);
        border-radius: 8px;
    }
    .mood:hover:not(:disabled) {
        filter: brightness(1.15);
    }
    .mood img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        filter: brightness(0.6);
    }
    .name {
        position: relative;
        max-width: 95%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 1.25em;
        font-weight: bold;
        color: white;
        text-shadow: 0 1px 4px rgb(0 0 0 / 0.9);
    }
    .none {
        font-size: 0.85em;
    }
    .mood.new {
        gap: 4px;
        border: 1px dashed var(--primary-lighter);
    }

    /* the same orange as a live slide */
    .mood.live,
    .clip.live {
        outline: 3px solid #ff8a1f;
        outline-offset: 1px;
    }
    .mood.selected,
    .clip.selected,
    .mood.over {
        outline: 3px solid var(--control);
        outline-offset: 1px;
    }

    .setup {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 12px;
        padding: 8px 12px;
        background-color: var(--primary);
        border-radius: 8px;
    }
    .setup p {
        flex: 1;
        white-space: normal;
    }
    .moodName {
        width: 160px;
        padding: 8px 10px;
        font: inherit;
        color: var(--text);
        background-color: rgb(0 0 0 / 0.2);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }
    .colors {
        display: flex;
        gap: 6px;
    }
    .color {
        width: 24px;
        height: 24px;
        padding: 0;
        border: none;
        border-radius: 50%;
    }
    .color.active {
        box-shadow:
            0 0 0 2px var(--primary),
            0 0 0 4px white;
    }

    .clips {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
        gap: 12px;
    }
    .clips.small {
        grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    }
    .buttons {
        display: flex;
        gap: 8px;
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

    .empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        width: 100%;
        min-height: 180px;
        border: 2px dashed var(--primary-lighter);
        border-radius: 10px;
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
