import { get, writable } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../../types/IPC/Main"
import type { Outputs } from "../../../types/Output"
import type { OutData } from "../../../types/Output"
import type { OutVisuals, OutVisualsLayer, VisualClip, VisualClipSettings, VisualLayer, VisualMood, VisualsFlow } from "../../../types/Visuals"
import { requestMain } from "../../IPC/main"
import { loadedState, outLocked, outputs, special, visuals } from "../../stores"
import { newToast, waitForStore } from "../../utils/common"
import { translateText } from "../../utils/language"
import { mediaBinUpdated } from "../drawer/media/mediaBin"
import { doesMediaExist, forgetMedia, getExtension, getFileName, getMediaType, locateMediaFile, removeExtension } from "../helpers/media"
import { getActiveOutputs, getAllActiveOutputIds } from "../helpers/output"
import { clearBackground } from "../output/clear"
import { stageMedia, unstageMedia } from "../output/preview/slidePreview"
import { addReadyMadeColumns, getCell, getColumnClip, getColumnName, getColumns, getColumnTargets, getLayers, getOutLayers, newColumn, newLayer, placeClips, setCell, type Cell, type Targets } from "./visualsGrid"
import { DEFAULT_FADE, FULL_MASTER, getReadyMadeName, isDark, isReadyMade, isSlides, MAX_LAYERS, MOOD_COLORS, pressBlack, showMaster, SLIDES_CLIP, sortReadyMade, withoutSlides, type Master } from "./visualsHelper"

// Visuals: looping clips behind the words, that keep playing when the slide changes.
// They are in a grid of layers & columns, like in Resolume. A mood is a column with a button.

export const getClips = (data = get(visuals)): VisualClip[] => data.clips || []
export const getFade = (data = get(visuals)) => data.fade ?? DEFAULT_FADE
export const getGrid = (data = get(visuals)) => ({ layers: getLayers(data), columns: getColumns(data), clips: [...getClips(data), SLIDES_CLIP] })
export const getFlow = (data = get(visuals)): VisualsFlow => data.flow || "background"
/** what can be played: the slides are only an input when the words go through the visuals */
function getPlayableGrid() {
    const grid = getGrid()
    return getFlow() === "lyrics" ? grid : { ...grid, clips: grid.clips.filter((a) => !isSlides(a)) }
}

/** the ones that can be started */
export function getMoods(data = get(visuals)) {
    const { layers, columns, clips } = getGrid(data)
    return columns.filter((a) => a.isMood && getColumnClip(a, layers, clips))
}

/** empty if it has been removed */
export function getMoodName(id: string, data = get(visuals)) {
    const columns = getColumns(data)
    const index = columns.findIndex((a) => a.id === id)
    return index < 0 ? "" : getColumnName(columns[index], index)
}

/** what the first active screen is playing */
export function getLiveVisuals(updater: Outputs = get(outputs)): OutVisuals | null {
    const id = getActiveOutputs(updater, true, true, true)[0]
    return updater[id]?.out?.visuals || null
}
export const getLiveLayers = (live: OutVisuals | null): OutVisualsLayer[] => (live && !live.covered && live.layers) || []

/** the part below the grid */
export const visualsTab = writable<"clips" | "faders">("clips")

/** the cell that is changed, and that clips are put into */
export const selectedCell = writable<Cell | null>(null)
/** a file that is dragged from the media bin */
export const draggedMedia = writable("")

// PLAY

export async function playCell({ layerId, columnId }: Cell) {
    const { columns, clips, layers } = getPlayableGrid()
    const clip = clips.find((a) => a.id === getCell(columns, { layerId, columnId })?.clipId)
    if (get(outLocked) || !clip) return
    if ((await repairClips([clip])).length) {
        newToast("visuals.missing")
        return
    }

    unstageMedia(getStagedId({ layerId, columnId }))
    updateLive({ [layerId]: columnId }, { moodId: "", replacesBackground: layers[0]?.id === layerId && !isSlides(clip) })
}

export const getStagedId = ({ layerId, columnId }: Cell) => `${layerId}_${columnId}`

/** the clip with what is live around it, in the preview */
export function previewCell(cell: Cell) {
    const isClip = () => {
        const { columns, clips } = getPlayableGrid()
        return clips.some((a) => a.id === getCell(columns, cell)?.clipId)
    }
    if (!isClip()) return

    const now = Date.now()
    const getOut = (live: OutData): OutData => {
        if (!isClip()) return live
        const current = live.visuals || null
        const withWords = getFlow() === "lyrics"
        const playing = getLiveLayers(current)
        const layers = getOutLayers(getPlayableGrid(), withWords ? playing : withoutSlides(playing), { [cell.layerId]: cell.columnId }, now)
        // it can be seen with its fader down as well
        layers.forEach((layer) => {
            if (layer.id === cell.layerId && layer.opacity < 0.05) layer.opacity = 1
        })
        return { ...live, visuals: { moodId: "", layers, fade: 0, withWords, covered: false } }
    }
    stageMedia({ id: getStagedId(cell), getOut, play: () => playCell(cell) })
}

/** starts all clips of the column, and clears the layers it has none in */
export async function playColumn(columnId: string) {
    if (get(outLocked)) return

    const grid = getPlayableGrid()
    const column = grid.columns.find((a) => a.id === columnId)
    if (!column) return

    // the others can be shown without a missing one
    const targets = getColumnTargets(grid, columnId)
    const getClip = (layerId: string) => (targets[layerId] && grid.clips.find((a) => a.id === column.cells?.[layerId]?.clipId)) || null
    const missing = (await repairClips(Object.keys(targets).flatMap((layerId) => getClip(layerId) || []))).map((a) => a.id)
    const isMissing = missing.length > 0
    Object.keys(targets).forEach((layerId) => {
        if (missing.includes(getClip(layerId)?.id || "")) targets[layerId] = null
    })
    if (isMissing) newToast("visuals.missing")
    if (isMissing && !Object.values(targets).some(Boolean)) return

    updateLive(targets, { moodId: columnId, replacesBackground: Object.keys(targets).some((layerId) => targets[layerId] && !isSlides(getClip(layerId))) })
}

/** a button without the grid next to it, so it can always be seen: faded out & hidden layers come back */
export function playMood(columnId: string, keepBlack = false) {
    if (get(outLocked)) return

    if (!keepBlack) showVisuals()

    const { layers, columns } = getGrid()
    const column = columns.find((a) => a.id === columnId)
    const isOff = (layer: VisualLayer) => !!column?.cells?.[layer.id] && (layer.hidden || (layer.opacity ?? 1) < 0.05)
    if (layers.some((a) => a.solo || isOff(a))) visuals.update((a) => ({ ...a, layers: layers.map((layer) => ({ ...layer, solo: false, ...(isOff(layer) ? { hidden: false, opacity: 1 } : {}) })) }))

    playColumn(columnId)
}

export const clearLayer = (layerId: string) => updateLive({ [layerId]: null })

function updateLive(targets: Targets = {}, { moodId, replacesBackground = false }: { moodId?: string; replacesBackground?: boolean } = {}) {
    if (get(outLocked)) return

    const isStarting = Object.values(targets).some(Boolean)
    const previous = Object.fromEntries(getAllActiveOutputIds().map((id) => [id, get(outputs)[id]?.out?.visuals || null]))
    // only starts something on a screen if it's asked to
    const ids = Object.keys(previous).filter((id) => isStarting || previous[id])
    if (!ids.length) return

    // full screen videos (and their sound) are replaced
    if (replacesBackground) {
        ids.forEach((id) => {
            const background = get(outputs)[id]?.out?.background
            if (background?.isStandalone || background?.muted === false) clearBackground(id)
        })
    }

    const now = Date.now()
    const grid = getPlayableGrid()
    const withWords = getFlow() === "lyrics"
    const { level, black } = getMaster()
    outputs.update((a) => {
        ids.forEach((id) => {
            if (!a[id]) return
            const current = previous[id]
            // something else was started after the visuals, so they start again
            const isCovered = !!current?.covered && !isStarting
            const playing = (isCovered ? current?.layers : getLiveLayers(current)) || []
            const layers = getOutLayers(grid, withWords ? playing : withoutSlides(playing), targets, now)
            const isEmpty = !layers.some((layer) => layer.clip)
            a[id].out = { ...a[id].out, visuals: isEmpty ? null : { moodId: moodId ?? current?.moodId ?? "", layers, fade: getFade() * 1000, withWords, covered: isCovered, master: level, black, masterFade: (!current?.covered && current?.masterFade) || 0 } }
        })
        return a
    })
}

/** what goes into what: the visuals behind the slides, or the words through the visuals */
export function changeFlow(flow: VisualsFlow) {
    if (get(outLocked)) return
    visuals.update((a) => ({ ...a, flow }))
    updateLive()
}

/** the output windows don't have the grid */
export async function syncFlow() {
    await waitForStore(loadedState, (a) => a.includes("synced_settings"), 60_000)
    visuals.subscribe((a) => {
        const lyricsFlow = getFlow(a) === "lyrics"
        if (!!get(special).lyricsFlow !== lyricsFlow) special.update((b) => ({ ...b, lyricsFlow }))
    })
}

export function clearVisuals() {
    if (get(outLocked)) return
    master.set(FULL_MASTER)

    const ids = getAllActiveOutputIds().filter((id) => get(outputs)[id]?.out?.visuals)
    if (!ids.length) return

    outputs.update((a) => {
        ids.forEach((id) => (a[id].out = { ...a[id].out, visuals: null }))
        return a
    })
}

// MASTER: all layers together, without the words

const SLIDER_FADE = 200

/** used for the next visuals when nothing is playing */
export const master = writable<Master>(FULL_MASTER)

export const getMaster = (live = getLiveVisuals(), next = get(master)): Master => (live ? { level: live.master ?? 1, black: live.black || "" } : next)

function setMaster({ level, black }: Master, masterFade: number) {
    if (get(outLocked)) return

    master.set({ level, black })
    const ids = getAllActiveOutputIds().filter((id) => get(outputs)[id]?.out?.visuals)
    if (!ids.length) return

    outputs.update((a) => {
        ids.forEach((id) => (a[id].out = { ...a[id].out, visuals: { ...a[id].out!.visuals!, master: level, black, masterFade } }))
        return a
    })
}

const getBlackFade = () => Math.max(1, getFade()) * 1000

export function toggleBlack(button: "fade" | "cut") {
    const { level, black } = getMaster()
    setMaster({ level, black: pressBlack(black, button) }, button === "fade" ? getBlackFade() : 0)
}

/** if they are black, or the master is all the way down */
export function showVisuals() {
    if (isDark(getMaster())) setMaster(showMaster(getMaster()), getBlackFade())
}

// a slider can change more often than the screens can be updated
let waiting: { [id: string]: number } = {}
/** the id of a layer, or "master" */
export function moveFader(id: string, value: number) {
    if (!Object.keys(waiting).length) setTimeout(moveFaders, 40)
    waiting[id] = value
}
function moveFaders() {
    const values = Object.entries(waiting)
    waiting = {}
    values.forEach(([id, value]) => {
        if (id !== "master") return changeLayer(id, { opacity: value })
        setMaster({ ...getMaster(), level: value }, SLIDER_FADE)
    })
}

// CHANGE THE GRID (and what is playing from it)

export function updateColumns(change: (columns: VisualMood[]) => VisualMood[]) {
    visuals.update((a) => ({ ...a, layers: getLayers(a), moods: change(getColumns(a)) }))
    updateLive()
}
export function updateLayers(change: (layers: VisualLayer[]) => VisualLayer[]) {
    visuals.update((a) => ({ ...a, layers: change(getLayers(a)), moods: getColumns(a) }))
    updateLive()
}

export const changeColumn = (id: string, data: Partial<VisualMood>) => updateColumns((columns) => columns.map((a) => (a.id === id ? { ...a, ...data } : a)))
export const changeLayer = (id: string, data: Partial<VisualLayer>) => updateLayers((layers) => layers.map((a) => (a.id === id ? { ...a, ...data } : a)))
export function changeCell(cell: Cell, settings: VisualClipSettings) {
    updateColumns((columns) => {
        const current = getCell(columns, cell)
        return current ? setCell(columns, cell, { ...current, ...settings }) : columns
    })
}

export function addLayer() {
    updateLayers((layers) => (layers.length < MAX_LAYERS ? [...layers, newLayer(uid(), layers.length)] : layers))
}
export function addColumn(afterId = "") {
    const column = newColumn()
    updateColumns((columns) => {
        const index = columns.findIndex((a) => a.id === afterId)
        return index < 0 ? [...columns, column] : [...columns.slice(0, index + 1), column, ...columns.slice(index + 1)]
    })
    return column.id
}
/** its clips stay in the library */
export function removeLayer(id: string) {
    clearLayer(id)
    updateLayers((layers) => (layers.length > 1 ? layers.filter((a) => a.id !== id) : layers))
    updateColumns((columns) => columns.map((column) => ({ ...column, cells: Object.fromEntries(Object.entries(column.cells || {}).filter(([layerId]) => layerId !== id)) })))
}
export const removeColumn = (id: string) => updateColumns((columns) => (columns.length > 1 ? columns.filter((a) => a.id !== id) : columns))

export function setIsMood(id: string, isMood: boolean) {
    updateColumns((columns) => {
        const color = MOOD_COLORS.find((a) => !columns.some((column) => column.isMood && column.color === a)) || MOOD_COLORS[0]
        return columns.map((a) => (a.id === id ? { ...a, isMood, color: a.color || color } : a))
    })
}

/** a new column of what is live */
export function saveLive() {
    const cells = Object.fromEntries(
        getLiveLayers(getLiveVisuals()).flatMap(({ id, clip }) => {
            if (!clip) return []
            const { path: _path, type: _type, startedAt: _startedAt, columnId: _columnId, ...cell } = clip
            return [[id, cell]]
        })
    )
    const columnId = addColumn()
    changeColumn(columnId, { cells })
    setIsMood(columnId, true)
    return columnId
}

export function setFade(seconds: number) {
    visuals.update((a) => ({ ...a, fade: seconds }))
}

// LIBRARY

/** returns the ids, also of the ones that were there already */
export function addClips(paths: string[], isEffect = false) {
    const existing = getClips().map((a) => a.path)
    const clips: VisualClip[] = []

    paths.forEach((path) => {
        const type = getMediaType(getExtension(path))
        if ((type !== "video" && type !== "image") || existing.includes(path)) return
        clips.push({ id: uid(), name: removeExtension(getFileName(path)), path, type, ...(isEffect ? { isEffect } : {}) })
    })
    if (clips.length) visuals.update((a) => ({ ...a, clips: [...(a.clips || []), ...clips] }))
    return paths.flatMap((path) => getClips().find((a) => a.path === path)?.id || [])
}

/** the clips that come with the app, in the empty columns */
export async function addReadyMade() {
    const files = await copyReadyMade()
    if (!files?.backgrounds.length) return

    const ids = [...addClips(sortReadyMade(files.backgrounds)), ...addClips(sortReadyMade(files.effects), true)]
    const readyMade = getClips().filter((clip) => ids.includes(clip.id))
    updateColumns((columns) => addReadyMadeColumns(columns, getGrid().layers, readyMade))
    visuals.update((a) => ({ ...a, readyMadeGrid: !files.failed.length }))
}

async function copyReadyMade(names?: string[]) {
    const files = await requestMain(Main.ADD_READY_MADE_VISUALS, { names }, undefined, 120_000)
    if (!files || files.failed.length) newToast([translateText("media.bin_failed"), files?.isDiskFull ? translateText("visuals.disk_full") : "", files?.failed.join(", ")].filter(Boolean).join(" "))
    if (files?.backgrounds.length || files?.effects.length) mediaBinUpdated.update((a) => a + 1)
    return files || null
}

/** the ready-made clips are put back if their files are gone, and others are looked for by name. Returns the ones that are still missing. */
export async function repairClips(clips = getClips()) {
    clips = clips.filter((a) => !isSlides(a))
    const exists = await Promise.all(clips.map((a) => doesMediaExist(a.path, true)))
    const missing = clips.filter((_, i) => !exists[i])
    if (!missing.length) return []

    const names = missing.flatMap((a) => getReadyMadeName(a.path) || [])
    const files = names.length ? await copyReadyMade(names) : null
    const restored = [...(files?.backgrounds || []), ...(files?.effects || [])]
    forgetMedia(missing.map((a) => a.path))

    const found: { [id: string]: string } = {}
    for (const { id, path } of missing) {
        const name = getReadyMadeName(path)
        const newPath = (name && restored.find((a) => isReadyMade(a, name))) || (await locateMediaFile(path))?.path
        if (newPath) found[id] = newPath
    }
    if (Object.keys(found).length) {
        visuals.update((a) => ({ ...a, clips: getClips(a).map((clip) => (found[clip.id] ? { ...clip, path: found[clip.id] } : clip)) }))
        updateLive()
    }
    return missing.filter((a) => !found[a.id])
}

/** files that were moved to another folder */
export function moveClips(getPath: (path: string) => string) {
    if (!getClips().some((a) => getPath(a.path) !== a.path)) return
    visuals.update((a) => ({ ...a, clips: getClips(a).map((clip) => ({ ...clip, path: getPath(clip.path) })) }))
    updateLive()
}

export function putInCell(cell: Cell, clipIds: string[]) {
    updateColumns((columns) => placeClips(columns, cell, clipIds))
    // it would do nothing otherwise
    if (clipIds.includes(SLIDES_CLIP.id) && getFlow() !== "lyrics") changeFlow("lyrics")
}

/** a file of the media bin, which becomes a clip */
export function putFileInCell(cell: Cell, path: string) {
    const ids = addClips([path])
    if (ids.length) putInCell(cell, ids)
}

/** the file stays in the media bin */
export function removeClip(id: string) {
    visuals.update((a) => ({
        ...a,
        clips: getClips(a).filter((clip) => clip.id !== id),
        layers: getLayers(a),
        moods: getColumns(a).map((column) => ({ ...column, cells: Object.fromEntries(Object.entries(column.cells || {}).filter(([_, cell]) => cell.clipId !== id)) }))
    }))
}
