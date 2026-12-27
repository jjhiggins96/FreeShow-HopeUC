// A screen has a "screen theme" (style). A slide theme (template) can also be put on a screen:
// that makes a screen theme with the same settings as before, where all slides use the slide theme.

import type { Styles } from "../../../types/Settings"
import type { Template } from "../../../types/Show"
import type { Categories } from "../../../types/Tabs"
import { isInFolder } from "./themeFolders"

export const isScriptureTheme = (template: Template | undefined, folders: Categories) => isInFolder(folders, template?.category, "scripture") || template?.settings?.mode === "scripture"

/** the slide theme that was chosen for the screen, if it has not been changed since */
export function getMadeFrom(style: Styles | undefined): string {
    const id = style?.madeFrom?.template || ""
    return id && (style!.template === id || style!.templateScripture === id) ? id : ""
}

/** the screen theme that was used before a slide theme was chosen */
export function getBaseTheme(styles: { [id: string]: Styles }, styleId: string): string {
    if (!getMadeFrom(styles[styleId])) return styleId
    const base = styles[styleId].madeFrom!.base
    return styles[base] ? base : ""
}

/** an existing screen theme for the slide theme, or a new one */
export function findOrMakeTheme(styles: { [id: string]: Styles }, templateId: string, template: Template, currentStyleId: string, defaultStyle: Styles, folders: Categories = {}, scriptureSlide = ""): { id: string; style: Styles | null } {
    const base = getBaseTheme(styles, currentStyleId)
    const existing = Object.keys(styles).find((id) => getMadeFrom(styles[id]) === templateId && styles[id].madeFrom!.base === base)
    if (existing) return { id: existing, style: null }

    const baseStyle = styles[base] || defaultStyle
    let name = template.name
    if (Object.values(styles).some((a) => a.name === name)) name += ` (${baseStyle.name})`

    const style: Styles = { ...JSON.parse(JSON.stringify(baseStyle)), name, madeFrom: { template: templateId, base } }
    style[isScriptureTheme(template, folders) ? "templateScripture" : "template"] = templateId
    // Bible verses have their own slide in the theme
    if (style.template === templateId && scriptureSlide) style.templateScripture = scriptureSlide
    return { id: "", style }
}
