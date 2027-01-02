import { get, writable } from "svelte/store"
import type { VisualCell } from "../../../types/Visuals"
import { confirmCustom } from "../../utils/popup"
import { translateText } from "../../utils/language"
import { unstageMedia } from "../output/preview/slidePreview"
import { addColumn, getGrid, getStagedId, previewCell, removeColumn, removeLayer, selectedCell, setIsMood, updateColumns } from "./visuals"
import { emptyCells, getCell, setCell, type Cell } from "./visualsGrid"

// The right click menus of the grid. What was clicked is in "data-layer-id" & "data-column-id".

/** a cut or copied clip, with its look */
const copied = writable<VisualCell | null>(null)
/** a column or layer that should be renamed */
export const renameRequest = writable<{ columnId?: string; layerId?: string } | null>(null)

const getTarget = (elem: HTMLElement | null): Cell => ({ layerId: elem?.dataset.layerId || "", columnId: elem?.dataset.columnId || "" })

const confirm = (id: string) => confirmCustom(translateText(`visuals.${id}`))
function isEmpty(cell: Partial<Cell>) {
    const { columns } = getGrid()
    return emptyCells(columns, cell) === columns
}

function copy(cell: Cell) {
    const value = getCell(getGrid().columns, cell)
    if (value) copied.set({ ...value })
}
function remove(cell: Cell) {
    unstageMedia(getStagedId(cell))
    updateColumns((columns) => setCell(columns, cell, null))
}

type MenuItem = { click: (target: Cell) => unknown; isDisabled?: (target: Cell) => boolean; isOn?: (target: Cell) => boolean }
const items: { [id: string]: MenuItem } = {
    visuals_preview: { click: previewCell },
    visuals_cut: {
        click: (cell) => {
            copy(cell)
            remove(cell)
        }
    },
    visuals_copy: { click: copy },
    visuals_paste: {
        click: (cell) => {
            const value = get(copied)
            if (!value) return
            updateColumns((columns) => setCell(columns, cell, { ...value }))
            selectedCell.set(cell)
        },
        // the clip can be removed from the library in the meantime
        isDisabled: () => !getGrid().clips.some((a) => a.id === get(copied)?.clipId)
    },
    visuals_reset: {
        click: (cell) => updateColumns((columns) => setCell(columns, cell, { clipId: getCell(columns, cell)!.clipId })),
        isDisabled: (cell) => Object.keys(getCell(getGrid().columns, cell) || {}).length < 2
    },
    visuals_remove_clip: { click: remove },

    visuals_rename: { click: ({ layerId, columnId }) => renameRequest.set(columnId ? { columnId } : { layerId }) },
    visuals_mood: {
        click: ({ columnId }) => setIsMood(columnId, !isMood(columnId)),
        isOn: ({ columnId }) => isMood(columnId)
    },
    visuals_insert_column: { click: ({ columnId }) => addColumn(columnId) },
    visuals_empty_column: {
        click: async ({ columnId }) => (await confirm("empty_column_confirm")) && updateColumns((columns) => emptyCells(columns, { columnId })),
        isDisabled: ({ columnId }) => isEmpty({ columnId })
    },
    visuals_remove_column: {
        click: async ({ columnId }) => (isEmpty({ columnId }) || (await confirm("remove_column_confirm"))) && removeColumn(columnId),
        isDisabled: () => getGrid().columns.length < 2
    },
    visuals_empty_layer: {
        click: async ({ layerId }) => (await confirm("empty_layer_confirm")) && updateColumns((columns) => emptyCells(columns, { layerId })),
        isDisabled: ({ layerId }) => isEmpty({ layerId })
    },
    visuals_remove_layer: {
        click: async ({ layerId }) => (isEmpty({ layerId }) || (await confirm("remove_layer_confirm"))) && removeLayer(layerId),
        isDisabled: () => getGrid().layers.length < 2
    }
}
const isMood = (columnId: string) => !!getGrid().columns.find((a) => a.id === columnId)?.isMood

export const gridMenuActions = Object.fromEntries(Object.entries(items).map(([id, item]) => [id, ({ contextElem }: { contextElem: HTMLElement | null }) => item.click(getTarget(contextElem))]))

/** null if it's an item of another menu */
export function getGridMenuState(id: string, elem: HTMLElement | null) {
    const item = items[id]
    if (!item) return null
    const target = getTarget(elem)
    return { disabled: !!item.isDisabled?.(target), enabled: !!item.isOn?.(target) }
}
