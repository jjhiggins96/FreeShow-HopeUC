// A theme can have several slides (like Title, Quote & Scripture). Every slide is a template of its own, so it can be used
// anywhere a template can: the first one is the theme itself, and the others point to it ("theme").

import type { Item, Template, TemplateSettings } from "../../../types/Show"

type Templates = { [id: string]: Template }
type WithId = Template & { id: string }

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

/** the theme the slide is in (its own id for the first slide) */
export function getThemeId(templates: Templates, id: string): string {
    const theme = templates[id]?.theme?.id || ""
    // a slide without a theme is shown as a theme, so it's never lost
    return templates[theme] && theme !== id && !templates[theme].theme ? theme : id
}

export const isTheme = (templates: Templates, id: string) => getThemeId(templates, id) === id

/** all slides of a theme, with the theme itself first */
export function getThemeSlides(templates: Templates, themeId: string): WithId[] {
    if (!templates[themeId]) return []

    const slides = Object.keys(templates)
        .filter((id) => id !== themeId && getThemeId(templates, id) === themeId)
        .map((id) => ({ ...templates[id], id }))
        .sort((a, b) => a.theme!.order - b.theme!.order || a.id.localeCompare(b.id))
    return [{ ...templates[themeId], id: themeId }, ...slides]
}

/** the name of the slide in its theme */
export const getSlideName = (slide: Template | undefined) => (slide?.theme ? slide.name : slide?.slideName) || ""

/** the name in lists where the theme is not shown */
export function getFullThemeName(templates: Templates, id: string): string {
    const themeId = getThemeId(templates, id)
    const name = templates[id]?.name || ""
    return themeId === id ? name : `${templates[themeId].name}: ${name}`
}

/** all templates, where the slides have the name & folder of their theme. For lists without themes */
export function getNamedTemplates(templates: Templates): Templates {
    const named: Templates = {}
    Object.keys(templates).forEach((id) => {
        const themeId = getThemeId(templates, id)
        named[id] = themeId === id ? templates[id] : { ...templates[id], name: getFullThemeName(templates, id), category: templates[themeId].category }
    })
    return named
}

/** the slide used for Bible verses, when the rest of the theme is not only for that */
export const getScriptureSlide = (templates: Templates, themeId: string) => getThemeSlides(templates, themeId).find((a) => a.id !== themeId && a.settings?.mode === "scripture")?.id || ""

/** the new "order" of the slides that change when a slide is moved up or down (the first one can't be moved) */
export function moveSlide(templates: Templates, id: string, direction: -1 | 1): { [id: string]: number } {
    const ids = getThemeSlides(templates, getThemeId(templates, id))
        .slice(1)
        .map((a) => a.id)
    const index = ids.indexOf(id)
    const newIndex = index + direction
    if (index < 0 || newIndex < 0 || newIndex >= ids.length) return {}

    ids.splice(index, 1)
    ids.splice(newIndex, 0, id)
    return Object.fromEntries(ids.map((slideId, i) => [slideId, i + 1] as const).filter(([slideId, order]) => templates[slideId].theme!.order !== order))
}

// COPY / EXPORT

export type PackedTheme = Template & { themeSlides?: Template[] }

/** a theme with its slides inside */
export function packTheme(templates: Templates, id: string): PackedTheme {
    const packed: PackedTheme = clone(templates[id])
    // a copy of one slide becomes a theme
    delete packed.theme
    const slides = isTheme(templates, id) ? getThemeSlides(templates, id).slice(1) : []
    if (slides.length) {
        packed.themeSlides = slides.map((a) => {
            const slide: Partial<WithId> = clone(a)
            delete slide.id
            return slide as Template
        })
    }
    return packed
}

export function unpackTheme(packed: PackedTheme, id: string, createId: () => string): { id: string; template: Template }[] {
    const { themeSlides = [], ...template } = clone(packed)
    return [{ id, template }, ...themeSlides.map((slide, i) => ({ id: createId(), template: { ...slide, isDefault: false, theme: { id, order: i + 1 } } }))]
}

// NEW SLIDES

export const SLIDE_LAYOUTS = ["title", "title_subtitle", "quote", "main_point", "scripture", "lower_third"] as const
export type SlideLayout = (typeof SLIDE_LAYOUTS)[number]

const SKIPPED_STYLES = ["font-size", "font-weight", "font-style", "line-height"]

/** the font & colors of the theme, as each layout has its own sizes */
function getTextStyle(theme: Template): string {
    const text = theme.items
        .flatMap((a) => a.lines || [])
        .flatMap((a) => a.text || [])
        .find((a) => a.style)
    return (text?.style || "")
        .split(";")
        .filter((a) => a.trim() && !SKIPPED_STYLES.includes(a.split(":")[0].trim()))
        .map((a) => a.trim() + ";")
        .join("")
}

/** a new slide that looks like the theme. "getText" gives the example texts */
export function getNewSlide(theme: Template, layout: SlideLayout, getText: (id: string) => string): { items: Item[]; settings: TemplateSettings } {
    const textStyle = getTextStyle(theme)
    const box = (position: [number, number, number, number], text: [string, string][], align = "", verticalAlign = "") => {
        const [left, top, width, height] = position
        return {
            style: `top: ${top}px;left: ${left}px;width: ${width}px;height: ${height}px;`,
            align: verticalAlign ? `align-items: ${verticalAlign};` : "",
            lines: [{ align: align ? `text-align: ${align};` : "", text: text.map(([value, style]) => ({ value, style: textStyle + style })) }]
        } as Item
    }

    const { backgroundColor, backgroundPath, overlayId } = theme.settings || {}
    const settings: TemplateSettings = JSON.parse(JSON.stringify({ backgroundColor, backgroundPath, overlayId }))

    const layouts: { [key in SlideLayout]: () => Item[] } = {
        title: () => [box([160, 390, 1600, 300], [[getText("title"), "font-size: 150px;font-weight: bold;"]])],
        title_subtitle: () => [box([160, 340, 1600, 240], [[getText("title"), "font-size: 150px;font-weight: bold;"]]), box([160, 590, 1600, 150], [[getText("subtitle"), "font-size: 70px;"]])],
        quote: () => [box([210, 270, 1500, 420], [[getText("quote_text"), "font-size: 90px;font-style: italic;"]]), box([210, 720, 1500, 110], [[getText("quote_name"), "font-size: 55px;"]])],
        // the words of a slide go in the first box
        main_point: () => [box([160, 260, 1600, 200], [[getText("point"), "font-size: 120px;font-weight: bold;"]], "left"), box([160, 490, 1600, 460], [[getText("text"), "font-size: 65px;"]], "left", "flex-start"), box([160, 130, 1600, 130], [["1", "font-size: 90px;font-weight: bold;"]], "left")],
        scripture: () => [
            box(
                [160, 100, 1600, 740],
                [
                    ["{scripture_number} ", "font-size: 40px;"],
                    ["{scripture_text}", "font-size: 80px;"]
                ],
                "left"
            ),
            box([160, 870, 1600, 110], [["{scripture_reference}", "font-size: 50px;"]])
        ],
        lower_third: () => [box([110, 780, 1700, 220], [[getText("text"), "font-size: 80px;"]])]
    }
    if (layout === "scripture") settings.mode = "scripture"

    return { items: layouts[layout](), settings }
}

/** themes sorted by name, for lists */
export const getThemesList = (templates: Templates): WithId[] =>
    Object.keys(templates)
        .filter((id) => templates[id] && isTheme(templates, id) && templates[id].settings?.mode !== "text")
        .map((id) => ({ ...templates[id], id }))
        .sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { numeric: true }))
