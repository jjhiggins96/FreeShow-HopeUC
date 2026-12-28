import type { Output } from "./Output"

// How one screen is spread over its outputs: the same picture on several displays (mirror),
// one picture across a grid of displays (grouped), or across overlapping projectors (edge blend).
// The screen's own "bounds" & "screen" is always the first output.

export type Bounds = { x: number; y: number; width: number; height: number }
export type ArrangementType = "mirror" | "grouped" | "edge_blend"
export type BlendMode = "linear" | "quadratic" | "cubic"

export interface OutputColor {
    enabled: boolean
    /** all values are -1 to 1 */
    brightness?: number
    contrast?: number
    saturation?: number
    red?: number
    green?: number
    blue?: number
}

/** top left, top right, bottom right, bottom left: pixels away from (or with a minus, towards) the center */
export type Corner = { x: number; y: number }
export interface CornerPin {
    enabled: boolean
    corners: Corner[]
}

/** one display, or a stand-in for one that is not connected yet */
export interface ScreenOutput {
    name?: string
    bounds: Bounds
    screen: string | null
    placeholder?: boolean
    colorAdjust?: OutputColor
    cornerPin?: CornerPin
}

/** where an output overlaps the next one */
export interface EdgeBlend {
    /** pixels */
    width: number
    mode: BlendMode
    /** how much of the overlap is faded (0 - 1) */
    radius: number
    /** makes up for projectors not being linear (0 - 1) */
    intensity: number
    /** lifts the black outside of the overlap, as black is brighter where two projectors meet (0 - 1) */
    blackLevel: number
}

export interface Arrangement {
    type: ArrangementType
    columns: number
    rows: number
    /** every output after the first */
    outputs: ScreenOutput[]
    /** one for each pair of neighbours (edge blend) */
    blends?: EdgeBlend[]
}

export const ARRANGEMENT_LIMITS: { [key in ArrangementType]: { min: number; max: number } } = { mirror: { min: 2, max: 8 }, grouped: { min: 1, max: 6 }, edge_blend: { min: 2, max: 6 } }
export const DEFAULT_BLEND: EdgeBlend = { width: 200, mode: "quadratic", radius: 1, intensity: 0.5, blackLevel: 0 }

type ArrangedOutput = Pick<Output, "bounds" | "screen"> & Partial<Output>

/** all the outputs of a screen, the first one included */
export function getScreenOutputs(output: ArrangedOutput): ScreenOutput[] {
    const { bounds, screen, placeholder, colorAdjust, cornerPin } = output
    const first: ScreenOutput = { name: output.outputName, bounds, screen, placeholder, colorAdjust, cornerPin }
    return output.arrangement ? [first, ...output.arrangement.outputs.slice(0, getOutputCount(output.arrangement) - 1)] : [first]
}

export function getOutputCount(arrangement: Pick<Arrangement, "columns" | "rows">) {
    return Math.max(1, arrangement.columns * arrangement.rows)
}

export function getBlend(arrangement: Arrangement, index: number): EdgeBlend {
    return { ...DEFAULT_BLEND, ...arrangement.blends?.[index] }
}

/** an overlap can't be wider than half of the picture, as only two outputs may meet */
function getOverlap(arrangement: Arrangement, index: number, outputWidth: number) {
    if (index < 0 || index >= arrangement.columns - 1) return 0
    return Math.min(Math.max(0, getBlend(arrangement, index).width), Math.floor(outputWidth / 2))
}

/** the size of the whole picture */
export function getScreenSize(output: ArrangedOutput): { width: number; height: number } {
    const { width, height } = output.bounds
    const arrangement = output.arrangement
    if (!arrangement || arrangement.type === "mirror") return { width, height }
    if (arrangement.type === "grouped") return { width: width * arrangement.columns, height: height * arrangement.rows }

    let total = width * arrangement.columns
    for (let i = 0; i < arrangement.columns - 1; i++) total -= getOverlap(arrangement, i, width)
    return { width: total, height }
}

/** the pixels of the whole picture that an output shows (sized as the first output) */
export function getOutputArea(output: ArrangedOutput, index: number): Bounds {
    const { width, height } = output.bounds
    const arrangement = output.arrangement
    if (!arrangement || arrangement.type === "mirror") return { x: 0, y: 0, width, height }
    if (arrangement.type === "grouped") return { x: (index % arrangement.columns) * width, y: Math.floor(index / arrangement.columns) * height, width, height }

    let x = 0
    for (let i = 0; i < index; i++) x += width - getOverlap(arrangement, i, width)
    return { x, y: 0, width, height }
}

/** what the window of one output needs to know to draw its part. Areas are parts (0 - 1) of the window or picture. */
export interface OutputPart {
    /** width / height of the whole picture, set when it has to fit in a window of another shape */
    ratio: number | null
    area: Bounds
    left: (EdgeBlend & { size: number }) | null
    right: (EdgeBlend & { size: number }) | null
    colorAdjust: OutputColor | null
    /** where the corners are moved, as parts of the window */
    corners: Corner[] | null
}

export function getOutputPart(output: ArrangedOutput, index: number): OutputPart {
    const current = getScreenOutputs(output)[index]
    const arrangement = output.arrangement
    const size = getScreenSize(output)
    const area = getOutputArea(output, index)

    const edge = (blendIndex: number) => {
        if (arrangement?.type !== "edge_blend") return null
        const overlap = getOverlap(arrangement, blendIndex, output.bounds.width)
        return overlap ? { ...getBlend(arrangement, blendIndex), size: overlap / output.bounds.width } : null
    }

    return {
        ratio: arrangement?.type === "mirror" ? size.width / size.height : null,
        area: { x: area.x / size.width, y: area.y / size.height, width: area.width / size.width, height: area.height / size.height },
        left: edge(index - 1),
        right: edge(index),
        colorAdjust: current?.colorAdjust?.enabled ? current.colorAdjust : null,
        corners: current?.cornerPin?.enabled ? getPinnedCorners(current.cornerPin.corners, current.bounds) : null
    }
}

const NO_CORNERS: Corner[] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 }
]
export const getCorners = (cornerPin: CornerPin | undefined) => NO_CORNERS.map((a, i) => ({ ...a, ...cornerPin?.corners?.[i] }))

function getPinnedCorners(corners: Corner[], { width, height }: Bounds): Corner[] {
    const direction = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
    ]
    // a quarter of the output is the most a corner can move
    const limit = (value: number) => Math.max(-0.25, Math.min(0.25, value))
    return getCorners({ enabled: true, corners }).map((a, i) => ({
        x: (direction[i][0] > 0 ? 1 : 0) + direction[i][0] * limit(a.x / width),
        y: (direction[i][1] > 0 ? 1 : 0) + direction[i][1] * limit(a.y / height)
    }))
}

/** how bright an output is at a point of the overlap (0 is its outer edge, 1 is where the overlap ends) */
export function getBlendOpacity({ mode, radius, intensity }: EdgeBlend, position: number) {
    const t = Math.max(0, Math.min(1, (position - 0.5) / Math.max(0.05, radius) + 0.5))
    const power = { linear: 1, quadratic: 2, cubic: 3 }[mode] || 1
    // both sides always add up to full brightness
    const light = t < 0.5 ? Math.pow(2 * t, power) / 2 : 1 - Math.pow(2 * (1 - t), power) / 2
    return Math.pow(light, 1 / (1 + intensity * 2.4))
}

/** CSS matrix3d that moves the corners of an element (origin at its top left corner) */
export function getCornerMatrix(corners: Corner[], width: number, height: number): string {
    const [p0, p1, p2, p3] = corners.map((a) => ({ x: a.x * width, y: a.y * height }))
    const dx1 = p1.x - p2.x
    const dx2 = p3.x - p2.x
    const dx3 = p0.x - p1.x + p2.x - p3.x
    const dy1 = p1.y - p2.y
    const dy2 = p3.y - p2.y
    const dy3 = p0.y - p1.y + p2.y - p3.y

    const divider = dx1 * dy2 - dx2 * dy1
    if (!divider || !width || !height) return "none"
    const g = (dx3 * dy2 - dx2 * dy3) / divider
    const h = (dx1 * dy3 - dx3 * dy1) / divider

    const a = p1.x - p0.x + g * p1.x
    const b = p3.x - p0.x + h * p3.x
    const d = p1.y - p0.y + g * p1.y
    const e = p3.y - p0.y + h * p3.y

    const m = [a / width, d / width, 0, g / width, b / height, e / height, 0, h / height, 0, 0, 1, 0, p0.x, p0.y, 0, 1]
    return `matrix3d(${m.map((n) => +n.toFixed(10)).join(", ")})`
}
