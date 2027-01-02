<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { activeRename, dictionary, selected } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import HiddenInput from "../../inputs/HiddenInput.svelte"
    import { isReadyMadeFolder } from "../../visuals/mediaFolders"
    import { draggedMedia } from "../../visuals/visuals"
    import { getBinFolderRenameId, moveToBinFolder, renameBinFolder } from "./binFolders"
    import { canEditMediaBin, isInMediaBin } from "./mediaBin"

    // a folder with images & videos, in the Library and on the Visuals page

    export let path: string
    export let name: string
    export let depth = 0
    export let count: number | null = null
    export let isOpen = false
    export let hasArrow = true
    export let isActive = false
    /** the top of the media bin: files in no folder */
    export let isTop = false
    export let icon = "folder"

    const dispatch = createEventDispatcher()

    // only real folders in the media bin can be changed
    $: canChange = isTop || (!isReadyMadeFolder(path) && isInMediaBin(path))
    $: folder = isTop ? "" : path
    $: renameId = getBinFolderRenameId(path)
    $: isRenaming = !isTop && $activeRename === renameId

    // files of the Library, a file on the Visuals page, or another folder
    let isOver = false
    const FOLDER_DRAG = "application/x-bin-folder"
    const getDraggedFiles = (): string[] => ($draggedMedia ? [$draggedMedia] : $selected.id === "media" || $selected.id === "audio" ? $selected.data.map((a) => a?.path || a?.id).filter(Boolean) : [])
    const hasDrag = (e: DragEvent) => !!e.dataTransfer?.types.includes(FOLDER_DRAG) || getDraggedFiles().length > 0

    function dragstart(e: DragEvent) {
        draggedMedia.set("")
        selected.set({ id: null, data: [] })
        e.dataTransfer?.setData(FOLDER_DRAG, path)
    }
    function dragover(e: DragEvent) {
        if (!canChange || !canEditMediaBin() || !hasDrag(e)) return
        e.preventDefault()
        e.stopPropagation()
        isOver = true
    }
    function drop(e: DragEvent) {
        isOver = false
        if (!canChange || !hasDrag(e)) return
        e.preventDefault()
        e.stopPropagation()
        const draggedFolder = e.dataTransfer?.getData(FOLDER_DRAG)
        const paths = draggedFolder ? [draggedFolder] : getDraggedFiles()
        moveToBinFolder(
            paths.filter((a) => a !== path),
            folder
        )
    }

    function click(e: MouseEvent) {
        // space and the arrow keys should still change the slide after a click
        if (e.detail) (e.currentTarget as HTMLElement).blur?.()
        if (!isRenaming) dispatch("open")
    }
    const toggle = () => dispatch("toggle")
</script>

<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
<!-- "div" while it has a text field, as space would press the button -->
<svelte:element
    this={isRenaming ? "div" : "button"}
    role={isRenaming ? "group" : "button"}
    class="folder {canChange ? `context #${isTop ? 'bin_folders' : 'bin_folder'}` : ''}"
    class:active={isActive}
    class:over={isOver}
    style="--depth: {depth};"
    data-bin-folder={canChange ? folder : undefined}
    data-title={name}
    draggable={canChange && !isTop && !isRenaming}
    aria-expanded={hasArrow ? isOpen : undefined}
    on:click={click}
    on:dragstart={dragstart}
    on:dragover={dragover}
    on:dragleave={() => (isOver = false)}
    on:drop={drop}
>
    {#if !isTop}
        <!-- svelte-ignore a11y-click-events-have-key-events -->
        <span class="arrow" class:hidden={!hasArrow} role="none" data-title={translateText("theming.subfolders", $dictionary)} on:click|stopPropagation={toggle}>
            <Icon id={isOpen ? "arrow_down" : "arrow_right"} size={1.3} white />
        </span>
    {/if}
    <Icon id={icon} size={1} white={!isActive} />
    <span class="name">
        {#if isRenaming}
            <HiddenInput value={name} id={renameId} allowEmpty={false} on:edit={(e) => renameBinFolder(path, e.detail.value)} />
        {:else}
            {name}
        {/if}
    </span>
    {#if count !== null}<span class="count">{count}</span>{/if}
</svelte:element>

<style>
    .folder {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        min-width: 0;
        min-height: 34px;
        padding: 0 10px 0 4px;
        padding-inline-start: calc(var(--depth) * 14px + 8px);
        font: inherit;
        text-align: start;
        color: var(--text);
        background: none;
        border: none;
        border-inline-start: 4px solid transparent;
        cursor: pointer;
    }
    .folder:hover {
        background-color: var(--hover);
    }
    .folder.active {
        background-color: var(--primary-darkest);
        border-inline-start-color: var(--control);
    }
    .folder.over {
        outline: 2px solid var(--control);
        outline-offset: -2px;
    }
    .arrow {
        display: flex;
        padding: 4px 0;
    }
    .arrow.hidden {
        visibility: hidden;
        pointer-events: none;
    }
    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .count {
        font-size: 0.8em;
        font-variant-numeric: tabular-nums;
    }
</style>
