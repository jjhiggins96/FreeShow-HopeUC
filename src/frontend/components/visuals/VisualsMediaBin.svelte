<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import type { FileFolder } from "../../../types/Main"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../IPC/main"
    import { dictionary, mediaFolders } from "../../stores"
    import { translateText } from "../../utils/language"
    import { imageExtensions, videoExtensions } from "../../values/extensions"
    import { addToMediaBin, MEDIA_BIN_ID, mediaBinUpdated } from "../drawer/media/mediaBin"
    import { previewMedia } from "../drawer/media/playMedia"
    import MediaBinDropZone from "../drawer/media/MediaBinDropZone.svelte"
    import { encodeFilePath, getExtension, getFileName, getMediaType, loadThumbnail, mediaSize, removeExtension } from "../helpers/media"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { stagedMedia } from "../output/preview/slidePreview"
    import { draggedMedia, putFileInCell, selectedCell } from "./visuals"

    // The images & videos of the media bin beside the grid, to drag them into it. The ready-made clips are files there as well.

    type File = FileFolder & { isFolder: false }

    $: path = $mediaFolders[MEDIA_BIN_ID]?.path || ""
    $: if (path && $mediaBinUpdated >= 0) readFiles(path)

    let files: File[] = []
    let loaded = false
    async function readFiles(folder: string) {
        const data = await requestMain(Main.READ_FOLDER, { path: folder })
        if (!data || folder !== path) return
        files = Object.values(data)
            .filter((a): a is File => !a.isFolder && ["video", "image"].includes(getMediaType(getExtension(a.name))))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        loaded = true
    }

    let search = ""
    $: shown = files.filter((a) => a.name.toLowerCase().includes(search.trim().toLowerCase()))

    function click(e: MouseEvent, filePath: string) {
        // space and the arrow keys should still change the slide after a click
        if (e.detail) (e.currentTarget as HTMLElement).blur()
        if ($selectedCell) putFileInCell($selectedCell, filePath)
    }

    function preview(e: MouseEvent, { path: filePath, name }: File) {
        if (e.detail) (e.currentTarget as HTMLElement).blur()
        previewMedia({ path: filePath, type: getMediaType(getExtension(name)) })
    }

    let hovered = ""

    const PICKER_ID = "visuals_bin"
    const pickFiles = () => sendMain(Main.OPEN_FILE, { channel: "MEDIA", id: PICKER_ID, filter: { name: "Media files", extensions: [...videoExtensions, ...imageExtensions] }, multiple: true })
    const pickListener = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.channel !== "MEDIA" || data.id !== PICKER_ID || !data.files?.length) return
        addToMediaBin(
            data.files.map((filePath) => ({ name: getFileName(filePath), path: filePath })),
            false
        )
    })
    onDestroy(() => {
        destroyMain(pickListener)
        draggedMedia.set("")
    })
</script>

<div class="bin border" data-testid="visuals_media_bin">
    <div class="heading">
        <p><T id="media.bin" /></p>
        <MaterialButton icon="add" title="media.bin_add_files" on:click={pickFiles} small />
    </div>
    <input class="search" type="text" bind:value={search} placeholder={translateText("main.search", $dictionary)} aria-label={translateText("main.search", $dictionary)} />

    <MediaBinDropZone showFiles={false}>
        <div class="files">
            {#each shown as file (file.path)}
                {@const isVideo = getMediaType(getExtension(file.name)) === "video"}
                <div class="file">
                    <button
                        class="play"
                        draggable="true"
                        data-title={file.name}
                        on:click={(e) => click(e, file.path)}
                        on:mouseenter={() => (hovered = file.path)}
                        on:mouseleave={() => (hovered = "")}
                        on:dragstart={(e) => {
                            draggedMedia.set(file.path)
                            e.dataTransfer?.setData("text", file.name)
                        }}
                        on:dragend={() => draggedMedia.set("")}
                    >
                        <div class="picture">
                            {#await loadThumbnail(file.path, mediaSize.drawerSize) then src}
                                <img src={encodeFilePath(src || file.path)} alt="" draggable="false" loading="lazy" />
                            {/await}
                            {#if hovered === file.path && isVideo}
                                <video src={encodeFilePath(file.path)} muted loop autoplay />
                            {/if}
                        </div>
                    </button>
                    <button class="title" class:staged={$stagedMedia?.id === file.path} data-title={translateText("visuals.preview_clip", $dictionary)} on:click={(e) => preview(e, file)}>{removeExtension(file.name)}</button>
                </div>
            {/each}
            {#if loaded && !files.length}
                <p class="empty"><T id="media.bin_empty" /></p>
            {/if}
        </div>
    </MediaBinDropZone>
</div>

<style>
    .bin {
        display: flex;
        flex-direction: column;
        /* all the space below the preview */
        flex: 1000;
        min-height: 180px;
        color: var(--text);
    }
    .heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 4px 6px 4px 10px;
        font-weight: bold;
    }
    .search {
        margin: 0 8px 8px;
        padding: 6px 10px;
        font: inherit;
        color: var(--text);
        background-color: var(--primary);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
    }

    .files {
        flex: 1;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
        grid-auto-rows: max-content;
        align-content: start;
        gap: 8px;
        padding: 0 8px 12px;
        overflow-y: auto;
    }
    .file {
        min-width: 0;
        overflow: hidden;
        background-color: var(--primary);
        border-radius: 6px;
    }
    .files button {
        display: block;
        width: 100%;
        min-width: 0;
        padding: 0;
        overflow: hidden;
        font: inherit;
        text-align: start;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
    }
    .files button:hover {
        background-color: var(--hover);
    }
    .picture {
        position: relative;
        aspect-ratio: 16 / 9;
        background-color: black;
    }
    img,
    video {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .files .title {
        padding: 4px 7px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.85em;
    }
    .files .title.staged {
        background-color: #1e8a3c;
    }
    .empty {
        grid-column: 1 / -1;
        padding: 12px 6px;
        white-space: normal;
        text-align: center;
    }
</style>
