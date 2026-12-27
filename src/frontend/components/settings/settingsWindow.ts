export type Area = { x: number; y: number; width: number; height: number }

export const DEFAULT_SIZE = { width: 980, height: 600 }
const MIN_SIZE = { width: 480, height: 280 }

/** keep the whole window inside of the app */
export function fitArea(area: Area, layer: { width: number; height: number }): Area {
    const width = Math.min(Math.max(area.width, MIN_SIZE.width), layer.width)
    const height = Math.min(Math.max(area.height, MIN_SIZE.height), layer.height)
    const x = Math.max(0, Math.min(area.x, layer.width - width))
    const y = Math.max(0, Math.min(area.y, layer.height - height))
    return { x, y, width, height }
}
