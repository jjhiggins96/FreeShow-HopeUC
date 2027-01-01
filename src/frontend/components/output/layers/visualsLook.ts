import type { VisualClipSettings } from "../../../../types/Visuals"

// How a clip (or the words) in the visuals looks. "width" is of the screen.

const blurSize = (data: VisualClipSettings, width: number) => (data.blur || 0) * width * 0.04

/** the tint is an svg filter with this id */
export function getFilter(data: VisualClipSettings, id: string, width: number) {
    const filters: string[] = []
    if (data.tint) filters.push(`url(#${id})`)
    else if (data.hue) filters.push(`hue-rotate(${data.hue}deg)`)
    if ((data.brightness ?? 1) !== 1) filters.push(`brightness(${data.brightness})`)
    if (data.blur) filters.push(`blur(${blurSize(data, width)}px)`)
    return filters.join(" ") || "none"
}

/** the edges of a blurred clip are see-through, so it has to cover more than the screen */
export function getTransform(data: VisualClipSettings, width: number, hasEdges = true) {
    const scale = (data.zoom || 1) * (hasEdges && width ? 1 + (blurSize(data, width) * 5) / width : 1)
    const parts: string[] = []
    if (data.x || data.y) parts.push(`translate(${(data.x || 0) * 100}%, ${(data.y || 0) * 100}%)`)
    if (data.rotation) parts.push(`rotate(${data.rotation}deg)`)
    if (scale !== 1 || data.mirror) parts.push(`scale(${data.mirror ? -scale : scale}, ${scale})`)
    return parts.length ? `transform: ${parts.join(" ")};` : ""
}

/** every color becomes a shade of this one */
export function getTintMatrix(color: string) {
    const row = (start: number) => {
        const value = parseInt(color.slice(start, start + 2), 16) / 255
        // white keeps the brightness, and the others get a bit more
        const amount = value * (color === "#ffffff" ? 1 : 1.4)
        return `${0.2126 * amount} ${0.7152 * amount} ${0.0722 * amount} 0 0`
    }
    return `${row(1)} ${row(3)} ${row(5)} 0 0 0 1 0`
}
