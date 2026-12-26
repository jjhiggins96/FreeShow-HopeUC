import { get } from "svelte/store"
import { activePopup, activeShow, alertMessage, categories, selected, showsCache, special, styles, templateApplied, templates } from "../../stores"
import { newToast } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { getFirstActiveOutput } from "../helpers/output"
import { deselect } from "../helpers/select"
import { getLayoutRef } from "../helpers/show"
import { _show } from "../helpers/shows"

const MAX_RECENT = 3

function addRecent(id: string) {
    special.update((a) => ({ ...a, recentThemes: [id, ...(a.recentThemes || []).filter((recent: string) => recent !== id)].slice(0, MAX_RECENT) }))
}

function alert(message: string) {
    alertMessage.set(message)
    activePopup.set("alert")
}

// only told once
let alerted = false

/** apply a slide theme to the selected slides, or to every slide in the open show. Returns false if it can't be done */
export function applyTheme(templateId: string, shiftItems = false): boolean {
    const show = get(activeShow)
    const cachedShow = get(showsCache)[show?.id || ""]
    if (!show || (show.type || "show") !== "show" || !cachedShow || !get(templates)[templateId]) {
        newToast("theming.open_song_first")
        return false
    }

    if (cachedShow.locked) {
        alert("show.locked")
        return false
    }

    const profile = getAccess("shows")
    if (profile.global === "read" || profile[cachedShow.category || ""] === "read") {
        alert("profile.locked")
        return false
    }

    // selected slides
    const ref = getLayoutRef()
    const selection = get(selected)
    if (selection.id === "slide" && selection.data.length < ref.length) {
        selection.data.forEach(({ index, showId }) => {
            const slideId = ref[index]?.id
            const groupSlide = _show(showId || "active")
                .slides([ref[index]?.parent?.id || slideId])
                .get()[0]
            if (!slideId || groupSlide?.locked) return

            const slideSettings = _show(showId || "active")
                .slides([slideId])
                .get("settings")
            const oldData = { style: clone(slideSettings) }
            const newData = { style: { ...clone(slideSettings), template: templateId } }

            history({ id: "slideStyle", oldData, newData, location: { page: "edit", show, slide: slideId } })
        })

        deselect()
        addRecent(templateId)
        return true
    }

    // the category would change it back
    if (get(categories)[cachedShow.category || ""]?.template) {
        alert("tips.category_template")
        return false
    }

    templateApplied.set(true)
    setTimeout(() => templateApplied.set(false), 500)

    history({ id: "TEMPLATE", newData: { id: templateId, data: { createItems: true, shiftItems } }, location: { page: "none", override: "show#" + show.id } })
    addRecent(templateId)

    // the screen has its own theme, so there might be no visible change
    if (get(special).styleTemplatePreview !== false && !alerted) {
        const screenTheme = get(styles)[getFirstActiveOutput()?.style || ""]
        if (screenTheme?.template) {
            alert("tips.style_template_active")
            alerted = true
        }
    }

    return true
}
