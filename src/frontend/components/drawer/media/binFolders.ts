import { get } from "svelte/store"
import { Main } from "../../../../types/IPC/Main"
import type { MediaBinMoves } from "../../../../types/Main"
import { requestMain } from "../../../IPC/main"
import { activeRename, audioPlaylists, effectsLibrary, media, projects, special } from "../../../stores"
import { newToast } from "../../../utils/common"
import { translateText } from "../../../utils/language"
import { confirmCustom } from "../../../utils/popup"
import { forgetMedia, getFileName } from "../../helpers/media"
import { addMoves, followMoves } from "../../helpers/movedMedia"
import { openFolders } from "../../visuals/mediaFolders"
import { moveClips } from "../../visuals/visuals"
import { addToMediaBin, binFolder, canEditMediaBin, isInMediaBin, mediaBinUpdated } from "./mediaBin"

// The folders in the media bin ("Backgrounds"). They are real folders, so they can be changed in Finder as well.

const RENAME_ID = "bin_folder_"
export const getBinFolderRenameId = (path: string) => RENAME_ID + path
export const startBinFolderRename = (path: string) => (canEditMediaBin() ? activeRename.set(getBinFolderRenameId(path)) : null)

export function setBinFolderOpen(path: string, isOpen: boolean) {
    openFolders.update((a) => {
        if (isOpen) a.add(path)
        else a.delete(path)
        return a
    })
}

/** at the top if there is no parent */
export async function createBinFolder(parent = "") {
    if (!canEditMediaBin()) return

    const path = await requestMain(Main.CREATE_MEDIA_BIN_FOLDER, { name: translateText("media.new_folder_name"), parent })
    if (!path) {
        newToast("media.bin_folder_failed")
        return
    }

    if (parent) setBinFolderOpen(parent, true)
    mediaBinUpdated.update((a) => a + 1)
    startBinFolderRename(path)
}

export async function renameBinFolder(path: string, name: string) {
    if (!name.trim() || name.trim() === getFileName(path) || !canEditMediaBin()) return
    finishMove(await requestMain(Main.RENAME_MEDIA_BIN_FOLDER, { path, name }))
}

/** files and folders. Files that are somewhere else on the computer are copied. */
export async function moveToBinFolder(paths: string[], folder: string) {
    if (!canEditMediaBin()) return

    const inBin = paths.filter(isInMediaBin)
    const others = paths.filter((a) => a && !isInMediaBin(a))
    if (inBin.length) finishMove(await requestMain(Main.MOVE_IN_MEDIA_BIN, { paths: inBin, folder }))
    if (others.length)
        await addToMediaBin(
            others.map((path) => ({ name: getFileName(path), path })),
            false,
            folder
        )
}

export async function removeBinFolder(path: string) {
    if (!isInMediaBin(path) || !canEditMediaBin()) return
    if (!(await confirmCustom(translateText("media.bin_remove_folder_confirm")))) return

    const result = await requestMain(Main.REMOVE_FROM_MEDIA_BIN, { paths: [path] }, undefined, 60_000)
    if (!result || result.failed.length) newToast("media.bin_remove_failed")
    else if (followMoves(get(binFolder), [{ from: path, to: "" }]) !== get(binFolder)) binFolder.set("")
    mediaBinUpdated.update((a) => a + 1)
}

/** everything that uses the files keeps working. Shows find them when they are opened (locateMediaFile). */
function finishMove(result: MediaBinMoves | undefined | null) {
    if (!result || result.failed.length) newToast(`${translateText("media.bin_move_failed")} ${result?.failed.join(", ") || ""}`)
    const moves = result?.moved || []
    if (!moves.length) return

    const getPath = (path: string) => (path ? followMoves(path, moves) : path)
    const isMoved = (path: string | undefined) => !!path && getPath(path) !== path

    special.update((a) => ({ ...a, movedMedia: addMoves(a.movedMedia, moves) }))
    forgetMedia(moves.flatMap(({ from, to }) => [from, to]))
    moveClips(getPath)

    if (Object.keys(get(media)).some(isMoved)) media.update((a) => Object.fromEntries(Object.entries(a).map(([path, data]) => [getPath(path), data])))
    if (get(effectsLibrary).some((a) => isMoved(a.path))) effectsLibrary.update((a) => a.map((effect) => ({ ...effect, path: getPath(effect.path) })))
    if (Object.values(get(audioPlaylists)).some((a) => a.songs?.some(isMoved))) audioPlaylists.update((a) => Object.fromEntries(Object.entries(a).map(([id, playlist]) => [id, { ...playlist, songs: playlist.songs?.map(getPath) }])))
    if (Object.values(get(projects)).some((a) => a.shows?.some(({ id }) => isMoved(id)))) {
        projects.update((a) => Object.fromEntries(Object.entries(a).map(([id, project]) => [id, project.shows?.some((show) => isMoved(show.id)) ? { ...project, shows: project.shows.map((show) => ({ ...show, id: getPath(show.id) })) } : project])))
    }

    openFolders.update((a) => new Set([...a].map(getPath)))
    binFolder.update(getPath)
    mediaBinUpdated.update((a) => a + 1)
}
