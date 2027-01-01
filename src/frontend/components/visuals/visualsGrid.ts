import { uid } from "uid"
import type { OutVisualsClip, OutVisualsLayer, VisualBlend, VisualCell, VisualClip, VisualClipSettings, VisualLayer, VisualLayerSettings, VisualMood, Visuals } from "../../../types/Visuals"
import { BLENDS, CLIP_RANGES, getDefaultMoods, isReadyMade, isSlides, TINTS } from "./visualsHelper"

// The grid of the visuals: layers (rows) & columns, with a clip in some of the cells.
// No store imports, so this can be unit tested & used by the iPad page.

const DEFAULT_LAYERS = 4
const DEFAULT_COLUMNS = 10

export const newLayer = (id: string, index: number): VisualLayer => ({ id, name: "", blend: index ? "screen" : "normal" })
export const newColumn = (id = uid()): VisualMood => ({ id, name: "", color: "" })

export const getLayers = (data: Visuals): VisualLayer[] => data.layers || Array.from({ length: DEFAULT_LAYERS }, (_, i) => newLayer(`layer${i + 1}`, i))

export function getColumns(data: Visuals): VisualMood[] {
    const columns = data.moods || getDefaultMoods()
    // from before the grid
    const converted = columns.map((column) => {
        if (!column.layers) return column
        const { layers, ...rest } = column
        const cells = Object.fromEntries(layers.flatMap((clipId, i) => (typeof clipId === "string" && clipId ? [[`layer${i + 1}`, { clipId }]] : [])))
        return { ...rest, isMood: true, cells }
    })
    if (data.layers) return converted

    // nothing has been changed yet
    const missing = Math.max(0, DEFAULT_COLUMNS - converted.length)
    return [...converted, ...Array.from({ length: missing }, (_, i) => newColumn(`column${converted.length + i + 1}`))]
}

export const getColumnName = (column: VisualMood | undefined, index: number, fallback = "Column") => column?.name || `${fallback} ${index + 1}`
export const getLayerName = (layer: VisualLayer | undefined, index: number, fallback = "Layer") => layer?.name || `${fallback} ${index + 1}`

/** the clip of its lowest layer (the slides have no picture, so they're only used if there is nothing else) */
export function getColumnClip(column: VisualMood, layers: VisualLayer[], clips: VisualClip[]) {
    const columnClips = layers.flatMap((layer) => clips.find((a) => a.id === column.cells?.[layer.id]?.clipId) || [])
    return columnClips.find((a) => !isSlides(a)) || columnClips[0] || null
}

// CHANGE

export type Cell = { layerId: string; columnId: string }

export function setCell(columns: VisualMood[], { layerId, columnId }: Cell, value: VisualCell | null): VisualMood[] {
    return columns.map((column) => {
        if (column.id !== columnId) return column
        const cells = { ...column.cells }
        if (value) cells[layerId] = value
        else delete cells[layerId]
        return { ...column, cells }
    })
}

export const getCell = (columns: VisualMood[], { layerId, columnId }: Cell) => columns.find((a) => a.id === columnId)?.cells?.[layerId] || null

/** all clips of a column or layer, the same array is returned if there are none */
export function emptyCells(columns: VisualMood[], { layerId, columnId }: Partial<Cell>) {
    const isRemoved = (column: VisualMood, id: string) => (!columnId || column.id === columnId) && (!layerId || id === layerId)
    if (!columns.some((column) => Object.keys(column.cells || {}).some((id) => isRemoved(column, id)))) return columns
    return columns.map((column) => ({ ...column, cells: Object.fromEntries(Object.entries(column.cells || {}).filter(([id]) => !isRemoved(column, id))) }))
}

/** they switch places, unless it's a copy */
export function moveCell(columns: VisualMood[], from: Cell, to: Cell, copy = false) {
    const value = getCell(columns, from)
    const replaced = getCell(columns, to)
    const moved = setCell(columns, to, value)
    return copy || (from.layerId === to.layerId && from.columnId === to.columnId) ? moved : setCell(moved, from, replaced)
}

/** clips go in the cell and the ones after it, and only the first one replaces something */
export function placeClips(columns: VisualMood[], { layerId, columnId }: Cell, clipIds: string[]) {
    let index = columns.findIndex((a) => a.id === columnId)
    if (index < 0) return columns

    clipIds.forEach((clipId, i) => {
        while (i > 0 && columns[index]?.cells?.[layerId]) index++
        if (!columns[index]) columns = [...columns, newColumn()]
        const id = columns[index].id
        // the look stays when a clip is replaced
        const settings = getCell(columns, { layerId, columnId: id })
        columns = setCell(columns, { layerId, columnId: id }, { ...settings, clipId })
        index++
    })
    return columns
}

export function moveItem<T extends { id: string }>(items: T[], id: string, amount: number) {
    const from = items.findIndex((a) => a.id === id)
    const to = Math.max(0, Math.min(items.length - 1, from + amount))
    if (from < 0 || to === from) return items
    const moved = [...items]
    moved.splice(to, 0, ...moved.splice(from, 1))
    return moved
}

function getValidRange(value: any, [min, max]: readonly [number, number, ...number[]]) {
    return typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : null
}

/** keeps valid values only (they can come from another device) */
export function getValidClipSettings(data: any): VisualClipSettings {
    const settings: any = {}
    Object.entries(CLIP_RANGES).forEach(([key, range]) => {
        const value = getValidRange(data?.[key], range)
        if (value !== null) settings[key] = value
    })
    if (typeof data?.mirror === "boolean") settings.mirror = data.mirror
    if (data?.tint === "" || TINTS.includes(data?.tint)) settings.tint = data.tint
    return settings
}
export function getValidLayerSettings(data: any): VisualLayerSettings {
    const settings: any = {}
    const opacity = getValidRange(data?.opacity, [0, 1])
    if (opacity !== null) settings.opacity = opacity
    if (BLENDS.includes(data?.blend)) settings.blend = data.blend as VisualBlend
    ;["hidden", "solo"].forEach((key) => {
        if (typeof data?.[key] === "boolean") settings[key] = data[key]
    })
    return settings
}

// PLAY

type Grid = { layers: VisualLayer[]; columns: VisualMood[]; clips: VisualClip[] }
/** by the id of the layer: a column to start its clip, null to clear it, and the others only get their new settings */
export type Targets = { [layerId: string]: string | null }

/** a column clears the layers it has no clip in */
export function getColumnTargets({ layers, columns, clips }: Grid, columnId: string): Targets {
    const column = columns.find((a) => a.id === columnId)
    const hasClip = (layer: VisualLayer) => clips.some((a) => a.id === column?.cells?.[layer.id]?.clipId)
    return Object.fromEntries(layers.filter((a) => !a.keep).map((layer) => [layer.id, hasClip(layer) ? columnId : null]))
}

/** what is sent to the screens */
export function getOutLayers({ layers, columns, clips }: Grid, previous: OutVisualsLayer[], targets: Targets, now: number): OutVisualsLayer[] {
    const isSolo = layers.some((a) => a.solo)

    const outLayers = layers.map((layer) => {
        const current = previous.find((a) => a.id === layer.id)?.clip || null
        const isVisible = !layer.hidden && (!isSolo || layer.solo)
        const out = { id: layer.id, blend: layer.blend || "normal", opacity: isVisible ? (layer.opacity ?? 1) : 0 }

        const target = targets[layer.id]
        if (target === null) return { ...out, clip: null }

        const columnId = target ?? current?.columnId ?? ""
        const cell = getCell(columns, { layerId: layer.id, columnId })
        const clip = clips.find((a) => a.id === cell?.clipId)
        // it keeps playing if it's removed from the grid
        if (!cell || !clip) return { ...out, clip: target ? null : current }

        return { ...out, clip: getOutClip(cell, clip, columnId, current, now) }
    })
    return keepOneSlides(outLayers, targets)
}

/** the words can only be in one place: the last started, or the highest */
function keepOneSlides(layers: OutVisualsLayer[], targets: Targets) {
    const all = layers.filter((a) => isSlides(a.clip)).reverse()
    if (all.length < 2) return layers
    const kept = all.find((a) => targets[a.id]) || all[0]
    return layers.map((a) => (isSlides(a.clip) && a !== kept ? { ...a, clip: null } : a))
}

function getOutClip(cell: VisualCell, clip: VisualClip, columnId: string, current: OutVisualsClip | null, now: number): OutVisualsClip {
    // it continues from the same place, also with another speed
    const speedChange = (current?.speed ?? 1) / (cell.speed ?? 1)
    const startedAt = current?.path !== clip.path ? now : speedChange === 1 ? current.startedAt : now - (now - current.startedAt) * speedChange
    return { ...cell, columnId, path: clip.path, type: clip.type, startedAt }
}

// READY-MADE CLIPS

const BACKGROUND = 0
const EFFECT = 1
// column id (or a new column): the background & effect
const READY_MADE_COLUMNS: [string, string, string?][] = [
    ["worship", "Aurora", "Light Rays"],
    ["upbeat", "Party Shapes"],
    ["prayer", "Violet Smoke", "Dust"],
    ["sermon", "Teal Drift"],
    ["welcome", "Rainbow Waves", "Confetti"],
    ["", "Sunrise", "Bokeh"],
    ["", "Stage Colour", "Haze"],
    ["", "Neon Tunnel", "Sparkle"],
    ["", "Triangles", "White Shapes"],
    ["", "Mono Silk", "Embers"],
    ["", "Kaleidoscope"],
    ["", "Pop Circles"],
    ["", "Colour Tiles"],
    ["", "Mono Cubes"],
    ["", "Mono Rings"],
    ["", "Mono Stripes"],
    ["", "Mono Dots"],
    ["", "Mono Squares"]
]

/** only fills empty columns */
export function addReadyMadeColumns(columns: VisualMood[], layers: VisualLayer[], readyMade: VisualClip[]) {
    const isUsed = (id: string) => columns.some((column) => Object.values(column.cells || {}).some((a) => a.clipId === id))
    const isEmpty = (column: VisualMood) => !Object.keys(column.cells || {}).length

    READY_MADE_COLUMNS.forEach(([id, ...names]) => {
        const clips = names.map((name) => readyMade.find((a) => name && isReadyMade(a.path, name)))
        if (!clips[BACKGROUND] || (!id && isUsed(clips[BACKGROUND].id))) return

        let column = id ? columns.find((a) => a.id === id) : columns.find((a) => isEmpty(a) && !a.isMood)
        if (id && (!column || !isEmpty(column))) column = columns.find((a) => isEmpty(a) && !a.isMood)
        if (!column) {
            column = newColumn()
            columns = [...columns, column]
        }

        const cells: VisualMood["cells"] = {}
        ;[BACKGROUND, EFFECT].forEach((i) => {
            const layer = layers[i]
            if (layer && clips[i]) cells[layer.id] = { clipId: clips[i]!.id }
        })
        const columnId = column.id
        columns = columns.map((a) => (a.id === columnId ? { ...a, cells } : a))
    })
    return columns
}
