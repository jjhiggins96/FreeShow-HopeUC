import { get } from "svelte/store"
import { categories, loadedState, shows, special } from "../../../stores"
import { waitForStore } from "../../../utils/common"
import { translateText } from "../../../utils/language"
import { getAccess } from "../../../utils/profile"
import { history } from "../../helpers/history"
import { canMoveFolder, getFolderAccess } from "../../helpers/themeFolders"

// Show categories can be inside another one ("parent"), like the folders of slide themes

const canEdit = (id: string) => getFolderAccess(getAccess("shows"), get(categories), id) === "write"

/** has the same icon & settings as the one it's in */
export function createShowFolder(parent = "") {
    if (!canEdit(parent)) return

    const { icon = null, template, action, metadata, isArchive } = get(categories)[parent] || {}
    const settings = Object.fromEntries(Object.entries({ template, action, metadata, isArchive }).filter(([_, a]) => a))
    setShowFolderClosed(parent, false)
    history({ id: "UPDATE", newData: { data: { name: "", icon, ...settings, ...(parent ? { parent } : {}) } }, location: { page: "drawer", id: "category_shows" } })
}

export function moveShowFolder(id: string, parent: string) {
    if (!canMoveFolder(get(categories), id, parent) || !canEdit(id) || !canEdit(parent)) return

    history({ id: "UPDATE", newData: { key: "parent", data: parent }, oldData: { id }, location: { page: "drawer", id: "category_shows_key" } })
    setShowFolderClosed(parent, false)
}

/** hide the categories inside it in the list */
export function setShowFolderClosed(id: string, closed: boolean) {
    const list: string[] = get(special).closedShowFolders || []
    if (!id || list.includes(id) === closed) return
    special.update((a) => ({ ...a, closedShowFolders: closed ? [...list, id] : list.filter((folder) => folder !== id) }))
}

/** once: an empty show category called "Backgrounds" is replaced by the folder with the images & videos */
export async function mergeBackgrounds() {
    await waitForStore(loadedState, (a) => a.includes("shows") && a.includes("synced_settings"), 60_000)
    if (get(special).backgroundsMerged || !get(loadedState).includes("shows")) return

    const name = translateText("media.bin").toLowerCase()
    const isUsed = (id: string) => Object.values(get(shows)).some((a) => a?.category === id) || Object.values(get(categories)).some((a) => a.parent === id)
    const empty = Object.keys(get(categories)).filter((id) => get(categories)[id].name?.trim().toLowerCase() === name && !isUsed(id))
    if (empty.length) categories.update((a) => Object.fromEntries(Object.entries(a).filter(([id]) => !empty.includes(id))))
    special.update((a) => ({ ...a, backgroundsMerged: true }))
}
