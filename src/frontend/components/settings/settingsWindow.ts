export type Area = { x: number; y: number; width: number; height: number }

const DEFAULT_SIZE = { width: 980, height: 600 }
const MIN_SIZE = { width: 480, height: 280 }

/** in the middle of the app, with some of the page visible around it */
export function centerArea(layer: { width: number; height: number }): Area {
    const { width, height } = fitArea({ x: 0, y: 0, width: Math.min(DEFAULT_SIZE.width, layer.width * 0.8), height: Math.min(DEFAULT_SIZE.height, layer.height * 0.8) }, layer)
    return { x: Math.round((layer.width - width) / 2), y: Math.round((layer.height - height) / 2), width, height }
}

/** a short message in the middle, that is not moved or resized */
export function messageArea(layer: { width: number; height: number }): Area {
    const width = Math.min(440, layer.width)
    const height = Math.min(160, layer.height)
    return { x: Math.round((layer.width - width) / 2), y: Math.round((layer.height - height) / 2), width, height }
}

/** keep the whole window inside of the app */
export function fitArea(area: Area, layer: { width: number; height: number }): Area {
    const width = Math.min(Math.max(area.width, MIN_SIZE.width), layer.width)
    const height = Math.min(Math.max(area.height, MIN_SIZE.height), layer.height)
    const x = Math.max(0, Math.min(area.x, layer.width - width))
    const y = Math.max(0, Math.min(area.y, layer.height - height))
    return { x, y, width, height }
}
