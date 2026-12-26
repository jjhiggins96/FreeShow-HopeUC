import type { Point, Rectangle } from "electron"

export const CLOSE_BUTTON_SIZE = 48
const CLOSE_BUTTON_MARGIN = 16

export type ScreenWindow = {
    id: string
    bounds: Rectangle
    alwaysOnTop: boolean
    focused: boolean
    /** higher = shown later, so it's in front */
    order: number
}

type Placement = {
    cursor: Point
    windows: ScreenWindow[]
    /** the app's own window, null when it's not visible */
    appBounds: Rectangle | null
    /** the display with the app on it, null when that is not the computer's main display */
    appDisplay: Rectangle | null
}

export function contains(area: Rectangle, point: Point) {
    return point.x >= area.x && point.x < area.x + area.width && point.y >= area.y && point.y < area.y + area.height
}

export function getCloseButtonBounds(bounds: Rectangle): Rectangle {
    return { x: Math.round(bounds.x + bounds.width - CLOSE_BUTTON_SIZE - CLOSE_BUTTON_MARGIN), y: Math.round(bounds.y + CLOSE_BUTTON_MARGIN), width: CLOSE_BUTTON_SIZE, height: CLOSE_BUTTON_SIZE }
}

/** the part of a window that is on a display */
function getOverlap(a: Rectangle, b: Rectangle): Rectangle {
    const x = Math.max(a.x, b.x)
    const y = Math.max(a.y, b.y)
    return { x, y, width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x), height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y) }
}

/** Which screen window should have a close button right now, and where. Never on a projector or another audience display. */
export function findCloseButton({ cursor, windows, appBounds, appDisplay }: Placement): { id: string; button: Rectangle } | null {
    if (!appDisplay || !contains(appDisplay, cursor)) return null

    const front = windows.filter((a) => contains(a.bounds, cursor)).sort((a, b) => Number(b.alwaysOnTop) - Number(a.alwaysOnTop) || b.order - a.order)[0]
    if (!front) return null

    // a screen is often larger than the computer's display (1920x1080 on a laptop), keep the button where it can be seen
    const visible = getOverlap(front.bounds, appDisplay)
    const minimum = CLOSE_BUTTON_SIZE + CLOSE_BUTTON_MARGIN * 2
    if (visible.width < minimum || visible.height < minimum) return null

    // a window that isn't kept on top can be behind the app
    if (!front.alwaysOnTop && !front.focused && appBounds && contains(appBounds, cursor)) return null

    return { id: front.id, button: getCloseButtonBounds(visible) }
}
