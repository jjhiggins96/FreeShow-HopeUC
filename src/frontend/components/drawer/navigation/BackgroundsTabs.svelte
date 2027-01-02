<script lang="ts">
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { activeDrawerTab, dictionary, drawerTabsData, labelsDisabled, mediaFolders } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { setDrawerTabData } from "../../helpers/historyHelpers"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { getFolderContent, getRows, isReadyMadeFolder, openFolders, type FolderContent } from "../../visuals/mediaFolders"
    import { serviceMode } from "../../main/serviceMode"
    import BinFolderRow from "../media/BinFolderRow.svelte"
    import { createBinFolder, setBinFolderOpen } from "../media/binFolders"
    import { binFolder, canEditMediaBin, MEDIA_BIN_ID, mediaBinUpdated } from "../media/mediaBin"

    // "Backgrounds" in the Library: the media bin and its folders

    const DEPTH = 8

    $: binPath = $mediaFolders[MEDIA_BIN_ID]?.path || ""
    $: isBinOpen = $activeDrawerTab === "media" && $drawerTabsData.media?.activeSubTab === MEDIA_BIN_ID

    let contents: { [path: string]: FolderContent } = {}
    $: if (binPath && $mediaBinUpdated >= 0) readFolders()
    async function readFolders() {
        const path = binPath
        const data = (await requestMain(Main.READ_FOLDER, { path, depth: DEPTH })) || {}
        if (path !== binPath) return
        contents = Object.fromEntries(
            Object.values(data)
                .filter((a) => a.isFolder)
                .map((a) => [a.path, getFolderContent(a.path, data, true)])
        )

        // removed in Finder
        if ($binFolder && !isReadyMadeFolder($binFolder) && !contents[$binFolder]) binFolder.set("")
    }

    $: rows = getRows(contents, binPath, [], $openFolders).flatMap((a) => (a.type === "folder" ? a : []))
    $: total = Object.values(contents).reduce((count, a) => count + a.files.length, 0)

    function open(folder: string) {
        binFolder.set(folder)
        setDrawerTabData("media", MEDIA_BIN_ID)
        activeDrawerTab.set("media")
    }

    const canEdit = canEditMediaBin()
    $: openFolder = isBinOpen && !isReadyMadeFolder($binFolder) ? $binFolder : ""
</script>

<div class="section" data-testid="library_backgrounds">
    <BinFolderRow path={binPath} name={translateText("media.bin", $dictionary)} icon="media" count={total} isTop hasArrow={false} isActive={isBinOpen && !$binFolder} on:open={() => open("")} />
    {#each rows as row (row.id)}
        <BinFolderRow path={row.path} name={row.label ? translateText(row.label, $dictionary) : row.name} depth={row.depth + 0.5} count={row.count} isOpen={row.isOpen} hasArrow={row.hasFolders} isActive={isBinOpen && $binFolder === row.path} on:open={() => open(row.path)} on:toggle={() => setBinFolderOpen(row.path, !row.isOpen)} />
    {/each}

    {#if canEdit && !$serviceMode}
        <div style="padding: 8px;">
            <MaterialButton style="width: 100%;" title={openFolder ? "theming.new_subfolder" : "new.folder"} variant="outlined" on:click={() => createBinFolder(openFolder)} small>
                <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
                {#if !$labelsDisabled}{#key openFolder}<T id={openFolder ? "theming.new_subfolder" : "new.folder"} />{/key}{/if}
            </MaterialButton>
        </div>
    {/if}
</div>

<style>
    /* same as NavigationSections.svelte */
    .section {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        margin-inline-end: 5px;
        overflow: hidden;
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-inline-start-width: 0;
        border-start-end-radius: 10px;
        border-end-end-radius: 10px;
    }
</style>
