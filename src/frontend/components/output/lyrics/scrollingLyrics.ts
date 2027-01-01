import type { Categories } from "../../../../types/Tabs"
import type { Item, LayoutRef, OutSlide, Show, Slide } from "../../../../types/Show"
import { _show } from "../../helpers/shows"

// "Scrolling lyrics": the whole song in one column, like in a music player. The words of the live slide are bright,
// and the column scrolls when the slide changes. Chosen as a text transition, so it can be set for everything, a theme or a slide.

export interface LyricsLine {
    text: string
    /** the position in its text box, used when a theme shows a few lines at a time */
    index: number
}
export interface LyricsSlide {
    /** the position in the song, as the same chorus can be there many times */
    index: number
    lines: LyricsLine[]
}
export interface LyricsLook {
    font?: string
    color?: string
    transform?: string
}
export interface LyricsView {
    /** another song (or arrangement) fades in, instead of scrolling */
    id: string
    slides: LyricsSlide[]
    current: number
    start: number | null
    end: number | null
    look: LyricsLook
}

type LineRange = { start: number | null; end: number | null }

const isTextItem = (item: Item | undefined) => !!item && (item.type || "text") === "text"
const getLineText = (line: any): string => (Array.isArray(line?.text) ? line.text.map((a) => a?.value || "").join("") : "")
const getText = (item: Item) => (Array.isArray(item.lines) ? item.lines.map(getLineText).join("\n") : "")

/** text with values like {time} is not something to sing */
function isLyrics(item: Item | undefined): boolean {
    if (!item || !isTextItem(item)) return false
    const text = getText(item)
    return !!text.trim() && !/\{[^{}]+\}/.test(text)
}

/** sermons, Bible verses etc. are shown one slide at a time as always */
export function isSong(show: Show | undefined, categories: Categories): boolean {
    if (!show || show.reference?.type) return false
    if (!show.category || show.category === "song" || categories[show.category]?.icon === "song") return true
    return !!(show.meta?.CCLI || show.meta?.artist)
}

function getSlideLines(slide: Slide | undefined): LyricsLine[] {
    const lines: LyricsLine[] = []
    slide?.items?.filter(isLyrics).forEach((item) => {
        item.lines!.forEach((line, index) => {
            getLineText(line)
                .replaceAll("[_VB]", " ")
                .split(/<br\s*\/?>|\n/)
                .map((text) => text.replace(/\s+/g, " ").trim())
                .filter(Boolean)
                .forEach((text) => lines.push({ text, index }))
        })
    })
    return lines
}

/**
 * null when the live slide has no lyrics
 * @param items the live slide with the theme applied
 * @returns rest: what's left on the slide (a logo, a clock etc.), as the words are in the column
 */
export function getLyrics(show: Show, outSlide: OutSlide, items: Item[], range?: LineRange): { view: LyricsView; rest: Item[] } | null {
    const layout: LayoutRef[] = _show(outSlide.id).layouts([outSlide.layout]).ref()[0] || []
    return createLyrics(show, outSlide, layout, items, range)
}

export function createLyrics(show: Show, outSlide: OutSlide, layout: LayoutRef[], items: Item[], range?: LineRange): { view: LyricsView; rest: Item[] } | null {
    const current = outSlide.index ?? -1
    if (!layout[current] || !show.slides) return null

    const slides = layout.map(({ id, data }, index) => ({ index, lines: data?.disabled && index !== current ? [] : getSlideLines(show.slides[id]) })).filter((a) => a.lines.length)
    if (!slides.some((a) => a.index === current)) return null

    // a theme can have its own text boxes
    const texts = (show.slides[layout[current].id].items || []).filter(isLyrics).map(getText)
    const isFromSlide = (item: Item) => isLyrics(item) && texts.includes(getText(item))

    const look = getLook(items.find(isFromSlide))
    const view = { id: `${outSlide.id}_${outSlide.layout}`, slides, current, start: range?.start ?? null, end: range?.end ?? null, look }
    return { view, rest: items.filter((a) => !isFromSlide(a)) }
}

// the font and color of the theme
function getLook(item: Item | undefined): LyricsLook {
    const style = item?.lines?.find((line) => getLineText(line).trim())?.text?.find((a) => a.value?.trim())?.style || ""
    const get = (key: string) => style.match(new RegExp(`(?:^|;)\\s*${key}\\s*:\\s*([^;]+)`))?.[1].trim()
    const look: LyricsLook = {}
    const [font, color, transform] = [get("font-family"), get("color"), get("text-transform")]
    if (font) look.font = font
    // a gradient can't be used as a text color
    if (color && !color.includes("gradient")) look.color = color
    if (transform) look.transform = transform
    return look
}

export function isBright(view: LyricsView, slide: LyricsSlide, line: LyricsLine): boolean {
    if (slide.index !== view.current) return false
    if (view.start === null || view.end === null) return true
    // a slide with fewer lines than expected is never left without a bright line
    const last = Math.max(...slide.lines.map((a) => a.index))
    const start = Math.min(view.start, last)
    return line.index >= start && line.index < Math.max(view.end, start + 1)
}
