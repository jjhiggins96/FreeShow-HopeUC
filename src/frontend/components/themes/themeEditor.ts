import { get } from "svelte/store"
import { uid } from "uid"
import type { Template } from "../../../types/Show"
import { activeEdit, activePage, activePopup, activeRename, activeShow, editHistory, overlays, refreshEditSlide, settingsWindow, showsCache, styles, templateCategories, templates } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { confirmCustom } from "../../utils/popup"
import { getAccess } from "../../utils/profile"
import { clone, keysToID, sortByName } from "../helpers/array"
import { history } from "../helpers/history"
import { getBaseTheme, getMadeFrom } from "../helpers/screenThemes"
import { getFolderAccess } from "../helpers/themeFolders"
import { getNewSlide, getScriptureSlide, getThemeId, getThemeSlides, getThemesList, moveSlide, type SlideLayout } from "../helpers/themeSlides"

// The theme editor is the template editor, with all slides of the theme in the left column (ThemeSlides.svelte)

export const canEditTheme = (id: string) => getFolderAccess(getAccess("templates"), get(templateCategories), get(templates)[getThemeId(get(templates), id)]?.category) === "write"

/** the last edited theme, or the one the open song has */
export function openThemeEditor(id = "") {
    const list = get(templates)
    const allowed = (themeId: string | undefined) => !!themeId && !!list[themeId] && list[themeId].settings?.mode !== "text" && canEditTheme(themeId)

    if (!id) {
        const lastEdited = [...get(editHistory)].reverse().find((a) => a.edit?.type === "template" && allowed(a.id))?.id
        const ofSong = get(showsCache)[get(activeShow)?.id || ""]?.settings?.template || ""
        id = [lastEdited, ofSong, "default", ...getThemesList(list).map((a) => a.id)].find(allowed) || ""
    }
    if (!allowed(id)) return

    settingsWindow.set(null)
    openSlide(id)
}

export function openSlide(id: string) {
    activeEdit.set({ type: "template", id, items: [] })
    refreshEditSlide.set(true)
    activePage.set("edit")
}

/** the last edited overlay, or the first one */
export function openOverlayEditor() {
    const list = get(overlays)
    const lastEdited = [...get(editHistory)].reverse().find((a) => a.edit?.type === "overlay" && list[a.id])?.id
    const id = lastEdited || sortByName(keysToID(list))[0]?.id
    if (!id) return

    settingsWindow.set(null)
    activeEdit.set({ type: "overlay", id, items: [] })
    refreshEditSlide.set(true)
    activePage.set("edit")
}

const updateTemplate = (id: string, key: string, data: any) => history({ id: "UPDATE", newData: { key, data }, oldData: { id }, location: { page: "edit", id: "template_key" } })

/** "copy" makes a copy of the open slide */
export function addThemeSlide(currentId: string, layout: SlideLayout | "copy") {
    const themeId = getThemeId(get(templates), currentId)
    const theme = get(templates)[themeId]
    if (!theme || !canEditTheme(themeId)) return

    const slides = getThemeSlides(get(templates), themeId)
    const order = Math.max(0, ...slides.map((a) => a.theme?.order || 0)) + 1
    const { items, settings } = layout === "copy" ? clone(get(templates)[currentId]) : getNewSlide(theme, layout, (id) => translateText(`theming.example_${id}`))
    const name = layout === "copy" ? translateText("theming.slide_name") + " " + (slides.length + 1) : translateText(`theming.layout_${layout}`)

    const id = uid()
    const slide: Template = { name, color: null, category: null, theme: { id: themeId, order }, items, settings }
    const hadScripture = getScriptureSlide(get(templates), themeId)
    history({ id: "UPDATE", newData: { data: slide }, oldData: { id }, location: { page: "edit", id: "template" } })

    // screens with this theme show Bible verses with it
    if (!hadScripture && settings?.mode === "scripture") setScreenScripture(themeId, "", id)

    openSlide(id)
}

function setScreenScripture(themeId: string, oldId: string, newId: string) {
    const isChanged = (id: string) => {
        const style = get(styles)[id]
        const base = get(styles)[getBaseTheme(get(styles), id)]?.templateScripture || ""
        return getMadeFrom(style) === themeId && style.template === themeId && (style.templateScripture || "") === (oldId || base)
    }
    if (!Object.keys(get(styles)).some(isChanged)) return

    styles.update((a) => {
        Object.keys(a)
            .filter(isChanged)
            .forEach((id) => {
                a[id] = { ...a[id], templateScripture: newId || a[getBaseTheme(a, id)]?.templateScripture || "" }
            })
        return a
    })
}

export function renameThemeSlide(id: string, name: string) {
    const template = get(templates)[id]
    if (!template || !name || !canEditTheme(id)) return
    updateTemplate(id, template.theme ? "name" : "slideName", name)
}

export function renameTheme(id: string, name: string) {
    name = name.trim()
    if (!name || !canEditTheme(id) || get(templates)[id]?.name === name) return
    history({ id: "UPDATE", newData: { key: "name", data: name }, oldData: { id }, location: { page: "edit", id: "template_name" } })
}

export function moveThemeSlide(id: string, direction: -1 | 1) {
    if (!canEditTheme(id)) return
    const themeId = getThemeId(get(templates), id)
    Object.entries(moveSlide(get(templates), id, direction)).forEach(([slideId, order]) => updateTemplate(slideId, "theme", { id: themeId, order }))
}

export async function deleteThemeSlide(id: string) {
    const themeId = getThemeId(get(templates), id)
    if (!canEditTheme(id)) return
    if (themeId === id) {
        newToast("theming.first_slide_tip")
        return
    }
    if (get(activePopup) || !(await confirmCustom(translateText("popup.delete_show_confirmation?")))) return

    const slides = getThemeSlides(get(templates), themeId)
    const index = slides.findIndex((a) => a.id === id)
    if (index < 1) return

    if (getScriptureSlide(get(templates), themeId) === id) setScreenScripture(themeId, id, slides.find((a, i) => i > 0 && a.id !== id && a.settings?.mode === "scripture")?.id || "")
    activeRename.set(null)
    if (get(activeEdit).id === id) openSlide((slides[index + 1] || slides[index - 1]).id)
    history({ id: "UPDATE", newData: { id }, location: { page: "edit", id: "template" } })
}
