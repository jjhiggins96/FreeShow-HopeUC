<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import { ToMain } from "../../../types/IPC/ToMain"
    import { destroyMain, receiveToMain, requestMain, sendMain } from "../../IPC/main"
    import { dictionary, mediaFolders } from "../../stores"
    import { translateText } from "../../utils/language"
    import { imageExtensions, videoExtensions } from "../../values/extensions"
    import { addToMediaBin, MEDIA_BIN_ID, mediaBinUpdated } from "../drawer/media/mediaBin"
    import { previewMedia } from "../drawer/media/playMedia"
    import MediaBinDropZone from "../drawer/media/MediaBinDropZone.svelte"
    import { encodeFilePath, getExtension, getFileName, getMediaType, loadThumbnail, mediaSize, removeExtension } from "../helpers/media"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { stagedMedia } from "../output/preview/slidePreview"
    import { getFolderContent, getRows, isReadyMadeFolder, openFolders, searchFiles, type FolderContent, type MediaItem } from "./mediaFolders"
    import { draggedMedia, putFileInCell, selectedCell } from "./visuals"

    // The images & videos beside the grid, to drag them into it: folders first, then the files of the media bin that aren't in any.
    // The ready-made clips are files of the media bin as well, but get folders of their own.

    $: binPath = $mediaFolders[MEDIA_BIN_ID]?.path || ""
    $: otherFolders = Object.entries($mediaFolders)
        .filter(([id, a]) => id !== MEDIA_BIN_ID && a.path && a.path !== binPath)
        .map(([_, a]) => ({ path: a.path!, name: translateText(a.name, $dictionary) || getFileName(a.path!) }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

    let contents: { [path: string]: FolderContent } = {}
    async function readFolders(paths: string[]) {
        const data = await requestMain(Main.READ_FOLDER, { path: paths })
        paths.forEach((path) => (contents[path] = getFolderContent(path, data || {})))
    }

    // other folders can be big, they are only read when they are open
    $: if (binPath && $mediaBinUpdated >= 0) readFolders([binPath, ...[...$openFolders].filter((a) => !isReadyMadeFolder(a))])

    function toggleFolder(e: MouseEvent, path: string) {
        if (e.detail) (e.currentTarget as HTMLElement).blur()
        openFolders.update((a) => {
            if (!a.delete(path)) a.add(path)
            return a
        })
    }

    let search = ""
    $: searchText = search.trim().toLowerCase()
    $: if (searchText) readAll()
    let isReading = false
    async function readAll() {
        if (isReading) return
        isReading = true
        let paths = [binPath, ...otherFolders.map((a) => a.path)]
        for (let depth = 0; depth < 6 && paths.length && searchText; depth++) {
            const unread = paths.filter((a) => a && !contents[a])
            if (unread.length) await readFolders(unread)
            paths = paths.flatMap((a) => contents[a]?.folders.map(({ path }) => path) || [])
        }
        isReading = false
    }

    $: rows = searchText ? searchFiles(contents, searchText) : getRows(contents, binPath, otherFolders, $openFolders)

    function click(e: MouseEvent, filePath: string) {
        // space and the arrow keys should still change the slide after a click
        if (e.detail) (e.currentTarget as HTMLElement).blur()
        if ($selectedCell) putFileInCell($selectedCell, filePath)
    }

    function preview(e: MouseEvent, { path: filePath, name }: MediaItem) {
        if (e.detail) (e.currentTarget as HTMLElement).blur()
        previewMedia({ path: filePath, type: getMediaType(getExtension(name)) })
    }

    function dragStart(e: DragEvent, file: MediaItem) {
        draggedMedia.set(file.path)
        e.dataTransfer?.setData("text", file.name)
    }

    /** there can be thousands of files in a folder */
    function whenVisible(elem: HTMLElement, show: () => void) {
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((a) => a.isIntersecting)) return
            observer.disconnect()
            show()
        })
        observer.observe(elem)
        return { destroy: () => observer.disconnect() }
    }
    let visible: { [path: string]: boolean } = {}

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
            {#each rows as row (row.id)}
                {#if row.type === "folder"}
                    <button class="folder" style="--depth: {row.depth};" aria-expanded={row.isOpen} on:click={(e) => toggleFolder(e, row.path)}>
                        <Icon id={row.isOpen ? "arrow_down" : "arrow_right"} size={1.3} white />
                        <Icon id="folder" size={1.1} white />
                        <span class="name">{row.label ? translateText(row.label, $dictionary) : row.name}</span>
                        {#if row.count !== null}<span class="count">{row.count}</span>{/if}
                    </button>
                {:else if row.type === "empty"}
                    <p class="note" style="--depth: {row.depth};"><T id="visuals.no_media_in_folder" /></p>
                {:else}
                    {@const file = row.file}
                    <div class="file" class:staged={$stagedMedia?.id === file.path} style="--depth: {row.depth};" use:whenVisible={() => (visible[file.path] = true)}>
                        <button class="play" draggable="true" data-title={file.name} on:click={(e) => click(e, file.path)} on:mouseenter={() => (hovered = file.path)} on:mouseleave={() => (hovered = "")} on:dragstart={(e) => dragStart(e, file)} on:dragend={() => draggedMedia.set("")}>
                            <div class="picture">
                                {#if visible[file.path]}
                                    {#await loadThumbnail(file.path, mediaSize.drawerSize) then src}
                                        <img src={encodeFilePath(src || file.path)} alt="" draggable="false" />
                                    {/await}
                                {/if}
                                {#if hovered === file.path && getMediaType(getExtension(file.name)) === "video"}
                                    <video src={encodeFilePath(file.path)} muted loop autoplay />
                                {/if}
                            </div>
                        </button>
                        <button class="title" draggable="true" data-title="{removeExtension(file.name)}: {translateText('visuals.preview_clip', $dictionary)}" on:click={(e) => preview(e, file)} on:dragstart={(e) => dragStart(e, file)} on:dragend={() => draggedMedia.set("")}>{removeExtension(file.name)}</button>
                    </div>
                {/if}
            {/each}
            {#if !searchText && contents[binPath] && !contents[binPath].files.length && !contents[binPath].folders.length}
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
        display: flex;
        flex-direction: column;
        min-width: 0;
        padding: 0 6px 12px;
        overflow-y: auto;
    }
    .files button {
        padding: 0;
        font: inherit;
        text-align: start;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
    }
    .files .folder,
    .file {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        min-width: 0;
        min-height: 34px;
        padding-inline-start: calc(var(--depth) * 14px + 2px);
        padding-inline-end: 8px;
        border-radius: 5px;
    }
    .files .folder:hover,
    .file:hover {
        background-color: var(--hover);
    }
    .name,
    .files .title {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.9em;
    }
    .name {
        font-weight: 600;
    }
    .count {
        font-size: 0.8em;
        font-variant-numeric: tabular-nums;
    }
    .files .title {
        align-self: stretch;
    }
    .file.staged {
        background-color: #1e8a3c;
    }
    .picture {
        position: relative;
        width: 48px;
        height: 27px;
        overflow: hidden;
        border-radius: 3px;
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
    .empty {
        padding: 12px 6px;
        white-space: normal;
        text-align: center;
    }
    .note {
        padding: 6px 8px;
        padding-inline-start: calc(var(--depth) * 14px + 8px);
        font-size: 0.85em;
    }
</style>
