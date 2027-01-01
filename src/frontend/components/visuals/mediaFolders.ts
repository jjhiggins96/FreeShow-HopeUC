import { writable } from "svelte/store"
import type { FileFolder } from "../../../types/Main"
import { imageExtensions, videoExtensions } from "../../values/extensions"
import { getReadyMadeType, sortReadyMade } from "./visualsHelper"

// The folders and files in the media bin of the Visuals page, as one list of rows

export type MediaItem = { path: string; name: string }
export type FolderContent = { folders: MediaItem[]; files: MediaItem[] }

type FolderRow = { type: "folder"; id: string; depth: number; path: string; name: string; label?: string; count: number | null; isOpen: boolean; hasFolders: boolean }
type FileRow = { type: "file"; id: string; depth: number; file: MediaItem }
type EmptyRow = { type: "empty"; id: string; depth: number }
export type MediaRow = FolderRow | FileRow | EmptyRow

/** paths, kept while the app is open */
export const openFolders = writable<Set<string>>(new Set())

export const READY_MADE_FOLDERS = ["backgrounds", "effects"] as const
export const READY_MADE_ID = "ready_made_"
export const isReadyMadeFolder = (path: string) => path.startsWith(READY_MADE_ID)

// folders that look like one file on a Mac, e.g. the library of Photos
const isPackage = (name: string) => /\.(photoslibrary|photolibrary|app|bundle|theater|tvlibrary|musiclibrary|imovielibrary|fcpbundle|key|pages|numbers)$/i.test(name)
const isMedia = (name: string) => [...imageExtensions, ...videoExtensions].includes(name.split(".").pop()!.toLowerCase())
const byName = (a: MediaItem, b: MediaItem) => a.name.localeCompare(b.name, undefined, { numeric: true })
const toItem = ({ path, name }: MediaItem): MediaItem => ({ path, name })

/** from the response of READ_FOLDER, which can hold several folders */
export function getFolderContent(path: string, data: { [path: string]: FileFolder }, keepEmpty = false): FolderContent {
    const folder = data[path]
    const items = folder?.isFolder ? folder.files.flatMap((a) => data[a] || []).filter((a) => !a.name.startsWith(".")) : []
    return {
        folders: items
            .filter((a) => a.isFolder && (keepEmpty || a.files.length) && !isPackage(a.name))
            .map(toItem)
            .sort(byName),
        files: items
            .filter((a) => !a.isFolder && isMedia(a.name))
            .map(toItem)
            .sort(byName)
    }
}

export function getRows(contents: { [path: string]: FolderContent }, binPath: string, otherFolders: MediaItem[], open: Set<string>): MediaRow[] {
    const rows: MediaRow[] = []
    const bin = contents[binPath] || { folders: [], files: [] }

    const addFiles = (files: MediaItem[], depth: number, parent: string) => files.forEach((file) => rows.push({ type: "file", id: `${parent}>${file.path}`, depth, file }))

    function addFolder({ path, name }: MediaItem, depth: number, parent: string) {
        const id = `${parent}>${path}`
        const content = contents[path]
        const isOpen = open.has(path)
        rows.push({ type: "folder", id, depth, path, name, count: content ? content.files.length + content.folders.length : null, isOpen, hasFolders: !!content?.folders.length })
        if (!isOpen || !content) return

        content.folders.forEach((a) => addFolder(a, depth + 1, id))
        addFiles(content.files, depth + 1, id)
        if (!content.folders.length && !content.files.length) rows.push({ type: "empty", id: `${id}>`, depth: depth + 1 })
    }

    READY_MADE_FOLDERS.forEach((type) => {
        const paths = sortReadyMade(bin.files.filter((a) => getReadyMadeType(a.path) === type).map((a) => a.path))
        if (!paths.length) return

        const path = READY_MADE_ID + type
        const isOpen = open.has(path)
        rows.push({ type: "folder", id: path, depth: 0, path, name: "", label: `visuals.${path}`, count: paths.length, isOpen, hasFolders: false })
        if (isOpen)
            addFiles(
                paths.map((a) => bin.files.find((file) => file.path === a)!),
                1,
                path
            )
    })
    bin.folders.forEach((a) => addFolder(a, 0, ""))
    otherFolders.forEach((a) => addFolder(a, 0, ""))
    addFiles(
        bin.files.filter((a) => !getReadyMadeType(a.path)),
        0,
        ""
    )

    return rows
}

/** in every folder that has been read */
export function searchFiles(contents: { [path: string]: FolderContent }, search: string): MediaRow[] {
    const files = new Map(Object.values(contents).flatMap((a) => a.files.map((file) => [file.path, file] as const)))
    return [...files.values()]
        .filter((a) => a.name.toLowerCase().includes(search))
        .sort(byName)
        .map((file) => ({ type: "file", id: file.path, depth: 0, file }))
}
