// ----- FreeShow -----
// Media bin: one folder where dropped media files are kept, so they're always available for reuse

import { shell } from "electron"
import fs from "fs"
import path from "path"
import type { MediaBinFile, MediaBinMoves, MediaBinResult } from "../../types/Main"
import type { ReadyMadeVisuals } from "../../types/Visuals"
import { getDataFolderPath, getExtension, sanitizeFileName } from "../utils/files"
import { audioExtensions, imageExtensions, videoExtensions } from "./media"

const binExtensions = [...imageExtensions, ...videoExtensions, ...audioExtensions]
const PARTIAL_EXTENSION = ".part"

// drawn by scripts/visuals/render.mjs
const READY_MADE_FOLDER = path.join(__dirname, "../../../public/visuals")

export function getMediaBinPath() {
    return getDataFolderPath("mediaBin")
}

// one at a time, so files with the same name can't overwrite each other
let queue: Promise<unknown> = Promise.resolve()
function enqueue<T>(action: () => Promise<T>): Promise<T> {
    const result = queue.then(action)
    queue = result.catch(() => null)
    return result
}

/** "folder" is a folder in the media bin */
export const addToMediaBin = (files: MediaBinFile[], folder?: string) => enqueue(() => addFiles(files, folder))

/** copied out of the app, so they work as any other media and don't move when the app is updated */
export function addReadyMadeVisuals(names?: string[], sourceFolder = READY_MADE_FOLDER): Promise<ReadyMadeVisuals> {
    return enqueue(async () => {
        const visuals: ReadyMadeVisuals = { backgrounds: [], effects: [], failed: [] }
        for (const type of ["backgrounds", "effects"] as const) visuals[type] = await copyReadyMade(path.join(sourceFolder, type), names, visuals)
        return visuals
    })
}

async function copyReadyMade(folder: string, names: string[] | undefined, result: ReadyMadeVisuals) {
    const added: string[] = []
    for (const name of await fs.promises.readdir(folder)) {
        if (!videoExtensions.includes(getExtension(name))) continue
        const clipName = path.basename(name, path.extname(name))
        if (names && !names.includes(clipName)) continue

        try {
            // read & written, as copying straight out of the packaged app isn't supported everywhere
            const content = await fs.promises.readFile(path.join(folder, name))
            const { filePath, exists } = await getAvailablePath(getMediaBinPath(), name, (existing) => existing.size === content.length)
            if (!exists) await writeSafely(filePath, (partialPath) => fs.promises.writeFile(partialPath, content))
            added.push(filePath)
        } catch (err) {
            console.error("Could not add ready-made visual:", err)
            result.failed.push(clipName)
            if ((err as NodeJS.ErrnoException)?.code === "ENOSPC") result.isDiskFull = true
        }
    }
    return added
}

async function addFiles(files: MediaBinFile[], folder?: string): Promise<MediaBinResult> {
    const result: MediaBinResult = { added: [], folders: [], unsupported: [], failed: [] }
    const binPath = getMediaBinPath()
    const target = (await isBinFolder(folder)) ? folder! : binPath

    for (const file of files) {
        const name = file.path ? path.basename(file.path) : file.name

        try {
            const stats = file.path ? await fs.promises.stat(file.path) : null
            if (stats?.isDirectory()) {
                result.folders.push(file.path!)
                continue
            }

            if (!binExtensions.includes(getExtension(name))) {
                result.unsupported.push(name)
                continue
            }

            if (file.path && stats) result.added.push(await copyIntoBin(binPath, target, file.path, name, stats))
            else if (file.data) result.added.push(await writeIntoBin(target, name, file.data))
            else result.failed.push(name)
        } catch (err) {
            console.error("Could not add file to media bin:", err)
            result.failed.push(name)
        }
    }

    return result
}

async function copyIntoBin(binPath: string, target: string, sourcePath: string, name: string, stats: fs.Stats) {
    // dragged from the bin itself
    if (isInsideFolder(binPath, sourcePath)) return sourcePath

    const { filePath, exists } = await getAvailablePath(target, name, (existing) => existing.size === stats.size && Math.abs(existing.mtimeMs - stats.mtimeMs) < 2000)
    if (exists) return filePath

    await writeSafely(filePath, async (partialPath) => {
        // clones instantly without using more disk space where the file system supports it (e.g. on Mac)
        await fs.promises.copyFile(sourcePath, partialPath, fs.constants.COPYFILE_FICLONE)
        // the modified time is used to recognize the same file later
        await fs.promises.utimes(partialPath, stats.atime, stats.mtime)
    })

    return filePath
}

async function writeIntoBin(target: string, name: string, dataUrl: string) {
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1)
    const extension = path.extname(name)
    const fileName = (sanitizeFileName(path.basename(name, extension)) || "Media") + extension
    const { filePath } = await getAvailablePath(target, fileName)

    await writeSafely(filePath, (partialPath) => fs.promises.writeFile(partialPath, Buffer.from(base64, "base64")))
    return filePath
}

// a half copied file should never show up as media
async function writeSafely(filePath: string, write: (tempPath: string) => Promise<void>) {
    const partialPath = filePath + PARTIAL_EXTENSION

    try {
        await write(partialPath)
        await fs.promises.rename(partialPath, filePath)
    } catch (err) {
        await fs.promises.rm(partialPath, { force: true }).catch(() => null)
        throw err
    }
}

// "video.mp4" > "video 2.mp4" if there's a different file with the same name
async function getAvailablePath(folder: string, name: string, isSame?: (existing: fs.Stats) => boolean, isFolder = false) {
    const extension = isFolder ? "" : path.extname(name)
    const baseName = path.basename(name, extension)

    for (let i = 1; ; i++) {
        const filePath = path.join(folder, i === 1 ? name : `${baseName} ${i}${extension}`)
        const existing = await fs.promises.stat(filePath).catch(() => null)
        if (!existing) return { filePath, exists: false }

        if (isSame?.(existing)) return { filePath, exists: true }
    }
}

// FOLDERS

/** in the media bin, or the media bin itself */
async function isBinFolder(folder: string | undefined) {
    if (!folder) return false
    const binPath = getMediaBinPath()
    if (path.resolve(folder) !== path.resolve(binPath) && !isInsideFolder(binPath, folder)) return false
    return !!(await fs.promises.stat(folder).catch(() => null))?.isDirectory()
}

/** returns the path, or an empty string if it could not be made */
export const createMediaBinFolder = (name: string, parent?: string) =>
    enqueue(async () => {
        try {
            const target = parent || getMediaBinPath()
            if (!(await isBinFolder(target))) return ""

            const { filePath } = await getAvailablePath(target, getFolderName(name), undefined, true)
            await fs.promises.mkdir(filePath)
            return filePath
        } catch (err) {
            console.error("Could not create folder in the media bin:", err)
            return ""
        }
    })

// a name that starts with a dot would be hidden
const getFolderName = (name: string) => sanitizeFileName(name).replace(/^[.\s]+/, "") || "Folder"

/** files & folders, into another folder in the media bin */
export const moveInMediaBin = (paths: string[], folder?: string) => enqueue(() => moveAll(paths.map((from) => ({ from, folder: folder || getMediaBinPath(), name: path.basename(from) }))))

export const renameMediaBinFolder = (folderPath: string, name: string) => enqueue(() => moveAll([{ from: folderPath, folder: path.dirname(folderPath), name: getFolderName(name) }]))

async function moveAll(items: { from: string; folder: string; name: string }[]): Promise<MediaBinMoves> {
    const binPath = getMediaBinPath()
    const result: MediaBinMoves = { moved: [], failed: [] }

    for (const { from, folder, name } of items) {
        try {
            if (!isInsideFolder(binPath, from) || !(await isBinFolder(folder))) throw new Error("Not in the media bin: " + from)
            // already there
            if (path.join(folder, name) === path.resolve(from)) continue
            // a folder can't be in itself
            if (path.resolve(folder) === path.resolve(from) || isInsideFolder(from, folder)) throw new Error("Can't be moved into itself: " + from)

            const isFolder = (await fs.promises.stat(from)).isDirectory()
            // only other capital letters, which is the same file on most computers
            const isSameName = path.join(folder, name).toLowerCase() === path.resolve(from).toLowerCase()
            const to = isSameName ? path.join(folder, name) : (await getAvailablePath(folder, name, undefined, isFolder)).filePath
            await fs.promises.rename(from, to)
            result.moved.push({ from, to })
        } catch (err) {
            console.error("Could not move in the media bin:", err)
            result.failed.push(path.basename(from))
        }
    }

    return result
}

export async function removeFromMediaBin(paths: string[]) {
    const binPath = getMediaBinPath()
    const removed: string[] = []
    const failed: string[] = []

    for (const filePath of paths) {
        try {
            // never touch the original files
            if (!isInsideFolder(binPath, filePath)) throw new Error("Not in the media bin: " + filePath)

            // can be restored from the trash
            await shell.trashItem(path.resolve(filePath))
            removed.push(filePath)
        } catch (err) {
            console.error("Could not remove file from media bin:", err)
            failed.push(filePath)
        }
    }

    return { removed, failed }
}

function isInsideFolder(folderPath: string, filePath: string) {
    const relative = path.relative(folderPath, filePath)
    return !!relative && relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative)
}
