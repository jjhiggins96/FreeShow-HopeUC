<script lang="ts">
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import { activeDrawerTab, drawerTabsData } from "../../../stores"
    import { isReadyMadeFolder } from "../../visuals/mediaFolders"
    import { binFolder, canEditMediaBin, dropFilesInMediaBin, MEDIA_BIN_ID } from "./mediaBin"

    /** open the media bin afterwards */
    export let showFiles = true

    // elements dragged inside the app can look like files (e.g. thumbnails)
    let internalDrag = false
    let fileOver = false

    function isFileDrag(e: DragEvent) {
        return !internalDrag && !!e.dataTransfer?.types.includes("Files") && canEditMediaBin()
    }

    function dragover(e: DragEvent) {
        if (!isFileDrag(e)) return

        e.preventDefault()
        e.dataTransfer!.dropEffect = "copy"
        fileOver = true
    }

    function dragleave(e: DragEvent) {
        // moved to a child element
        if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) return
        fileOver = false
    }

    function drop(e: DragEvent) {
        fileOver = false
        if (!isFileDrag(e)) return

        // don't let the sidebar handle it as well
        e.preventDefault()
        e.stopPropagation()
        dropFilesInMediaBin([...e.dataTransfer!.files], showFiles, getFolder(e.target as HTMLElement))
    }

    // dropped on a folder, or in the one that is open
    function getFolder(target: HTMLElement) {
        const folder = target.closest<HTMLElement>("[data-bin-folder]")?.dataset.binFolder
        if (folder !== undefined) return folder

        const isBinOpen = showFiles && $activeDrawerTab === "media" && $drawerTabsData.media?.activeSubTab === MEDIA_BIN_ID
        return isBinOpen && !isReadyMadeFolder($binFolder) ? $binFolder : ""
    }
</script>

<svelte:window on:dragstart|capture={() => (internalDrag = true)} on:dragend|capture={() => (internalDrag = false)} />

<div class="zone" data-testid="media_bin_drop_zone" on:dragover={dragover} on:dragleave={dragleave} on:drop|capture={drop}>
    <slot />

    {#if fileOver}
        <div class="overlay">
            <Icon id="import" size={3} white />
            <p><T id="media.bin_drop" /></p>
        </div>
    {/if}
</div>

<style>
    .zone {
        position: relative;
        display: flex;
        flex: 1;
        min-width: 0;
        height: 100%;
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
        background-color: rgb(0 0 0 / 0.93);
        color: white;
        border: 2px dashed var(--secondary);
        border-radius: 10px;
    }
</style>
