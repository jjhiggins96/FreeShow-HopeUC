// Slide themes are sorted in folders (templateCategories), and a folder can be inside another folder.

import type { Categories } from "../../../types/Tabs"

type Access = { [id: string]: string }

/** the folder it's in, or "" at the top level (also when that folder has been deleted) */
export function getParentFolder(folders: Categories, id: string): string {
    const parent = folders[id]?.parent || ""
    if (!folders[parent]) return ""

    // two folders could be moved into each other on different computers
    const seen: string[] = []
    let current = parent
    while (folders[current] && !seen.includes(current)) {
        if (current === id) return ""
        seen.push(current)
        current = folders[current].parent || ""
    }

    return parent
}

/** all folders from the top level, including itself */
export function getFolderPath(folders: Categories, id: string): string[] {
    const path = [id]
    let parent = getParentFolder(folders, id)
    while (parent && !path.includes(parent)) {
        path.unshift(parent)
        parent = getParentFolder(folders, parent)
    }
    return path
}

/** directly in the folder, or in any folder inside it */
export const isInFolder = (folders: Categories, id: string | null | undefined, folderId: string) => getFolderPath(folders, id || "").includes(folderId)

export const isFolderArchived = (folders: Categories, id: string | null | undefined) => getFolderPath(folders, id || "").some((a) => folders[a]?.isArchive)

/** "all" & "unlabeled" are not real folders */
export function isShownInFolder(folders: Categories, category: string | null | undefined, folderId: string) {
    if (folderId === "all") return !isFolderArchived(folders, category)
    if (folderId === "unlabeled") return !category || !folders[category]
    return isInFolder(folders, category, folderId)
}

export const canMoveFolder = (folders: Categories, id: string, targetId: string) => !!folders[id] && getParentFolder(folders, id) !== targetId && (!targetId || (!!folders[targetId] && !isInFolder(folders, targetId, id)))

/** a folder never has more access than the folder it's in */
export function getFolderAccess(access: Access, folders: Categories, id: string | null | undefined): "none" | "read" | "write" {
    const levels = [access.global, ...getFolderPath(folders, id || "").map((a) => access[a])]
    return levels.includes("none") ? "none" : levels.includes("read") ? "read" : "write"
}

/** each folder is followed by the folders inside it (the order is kept) */
export function getFolderTree<T extends { id: string }>(folders: Categories, list: T[]): (T & { depth: number; hasSubfolders: boolean })[] {
    const parentInList = (id: string) => {
        const parent = getParentFolder(folders, id)
        return list.some((a) => a.id === parent) ? parent : ""
    }
    const getLevel = (parent: string, depth: number): (T & { depth: number; hasSubfolders: boolean })[] =>
        list
            .filter((a) => parentInList(a.id) === parent)
            .flatMap((a) => {
                const subfolders = getLevel(a.id, depth + 1)
                return [{ ...a, depth, hasSubfolders: !!subfolders.length }, ...subfolders]
            })

    return getLevel("", 0)
}
