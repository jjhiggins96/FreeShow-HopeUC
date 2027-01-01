import { get, writable } from "svelte/store"
import { Main } from "../../../../types/IPC/Main"
import type { MediaBinFile } from "../../../../types/Main"
import { requestMain } from "../../../IPC/main"
import { activeDrawerTab, dataPath, mediaFolders } from "../../../stores"
import { newToast } from "../../../utils/common"
import { translateText } from "../../../utils/language"
import { confirmCustom } from "../../../utils/popup"
import { getAccess } from "../../../utils/profile"
import { LIBRARY_TABS } from "../../../values/tabs"
import { addDrawerFolder } from "../../helpers/dropActions"
import { setDrawerTabData } from "../../helpers/historyHelpers"

// Media bin: drop any image, video or audio file, and it's copied into the app's own folder.
// It is a regular media folder with a fixed id, so search, "All" & locating missing files includes it.

export const MEDIA_BIN_ID = "media_bin"

/** the folder that is open in the Library: a path, a group of ready-made clips (isReadyMadeFolder), or empty for the files in none */
export const binFolder = writable("")

/** changes when files are added or removed */
export const mediaBinUpdated = writable(0)

// large videos on a slow USB drive can take a while
const COPY_TIMEOUT = 60 * 60 * 1000

let binPath = ""

let initialized = false
export function initMediaBin() {
    if (initialized) return
    initialized = true

    // the data location can be changed
    dataPath.subscribe(updatePath)
    // settings can be loaded/restored/synced from another computer
    mediaFolders.subscribe(updateFolder)
}

async function updatePath() {
    binPath = (await requestMain(Main.GET_MEDIA_BIN_PATH)) || binPath
    updateFolder()
}

function updateFolder() {
    if (!binPath || get(mediaFolders)[MEDIA_BIN_ID]?.path === binPath) return

    mediaFolders.update((a) => {
        a[MEDIA_BIN_ID] = { ...a[MEDIA_BIN_ID], name: "media.bin", icon: "media", path: binPath, default: true }
        return a
    })
}

export function isInMediaBin(path: string | undefined) {
    if (!path || !binPath) return false
    return path.startsWith(binPath) && ["/", "\\"].includes(path[binPath.length])
}

export function canEditMediaBin() {
    return getAccess("media").global !== "read"
}

export async function dropFilesInMediaBin(files: File[], showFiles = true, folder = "") {
    if (!files.length || !canEditMediaBin()) return []
    return await addToMediaBin(await Promise.all(files.map(convertFile)), showFiles, folder)
}

async function convertFile(file: File): Promise<MediaBinFile> {
    let path = ""
    try {
        path = window.api.showFilePath(file)
    } catch (err) {
        console.error("Error getting file path:", err)
    }
    if (path) return { name: file.name, path }

    // dragged from e.g. a browser
    return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve({ name: file.name, data: reader.result as string })
        reader.onerror = () => resolve({ name: file.name })
        reader.readAsDataURL(file)
    })
}

/** returns the paths of the copies */
export async function addToMediaBin(files: MediaBinFile[], showFiles = true, folder = ""): Promise<string[]> {
    if (!files.length || !canEditMediaBin()) return []

    // only noticeable with large files
    const copyingTimeout = setTimeout(() => newToast("media.bin_adding"), 800)
    const result = await requestMain(Main.ADD_TO_MEDIA_BIN, { files, folder }, undefined, COPY_TIMEOUT)
    clearTimeout(copyingTimeout)

    if (!result) {
        newToast("media.bin_failed")
        return []
    }

    // folders are linked, like before
    result.folders.forEach((path) => addDrawerFolder({ path }, "media"))

    if (result.unsupported.length) newToast(`${translateText("media.bin_unsupported")} ${result.unsupported.join(", ")}`)
    if (result.failed.length) newToast(`${translateText("media.bin_failed")} ${result.failed.join(", ")}`)
    if (!result.added.length) return []

    mediaBinUpdated.update((a) => a + 1)
    newToast("media.bin_added")

    // show the new files
    if (showFiles && LIBRARY_TABS.includes(get(activeDrawerTab))) {
        binFolder.set(folder)
        setDrawerTabData("media", MEDIA_BIN_ID)
        activeDrawerTab.set("media")
    }
    return result.added
}

export async function removeFromMediaBin(paths: string[]) {
    paths = paths.filter(isInMediaBin)
    if (!paths.length || !canEditMediaBin()) return
    if (!(await confirmCustom(translateText("media.bin_remove_confirm")))) return

    const result = await requestMain(Main.REMOVE_FROM_MEDIA_BIN, { paths }, undefined, 60000)
    if (!result || result.failed.length) newToast("media.bin_remove_failed")
    mediaBinUpdated.update((a) => a + 1)
}
