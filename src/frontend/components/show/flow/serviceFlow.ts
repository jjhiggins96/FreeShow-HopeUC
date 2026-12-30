import { getContext, setContext } from "svelte"
import { derived, get, writable, type Readable } from "svelte/store"
import type { ProjectShowRef, ShowRef } from "../../../../types/Projects"
import { activeEdit, activeShow, focusMode, selected, showsCache } from "../../../stores"
import { swichProjectItem } from "../../helpers/showActions"
import { deselect } from "../../helpers/select"

// Service flow: every section and item of the opened event in one long scroll (ServiceFlow.svelte).
// Scrolling only looks around. An item is opened (activeShow) when pressing it, so menus, popups & keys work on the right one.

const CONTEXT = "service_flow_item"

/** let the previews inside an item know if it is the opened one */
export function setFlowItem(isActive: Readable<boolean>) {
    setContext(CONTEXT, isActive)
}

export const isInFlow = () => !!getContext(CONTEXT)

/** if the extra controls of an item should be visible: always, except in focus mode & on items in the flow that aren't opened */
export function itemControls(): Readable<boolean> {
    return getContext<Readable<boolean> | undefined>(CONTEXT) || derived(focusMode, (a) => !a)
}

/** scroll to an item that is already opened */
export const flowScroll = writable<{ index: number } | null>(null)
export function scrollToFlowItem(index: number | null | undefined) {
    if (typeof index === "number") flowScroll.set({ index })
}

export const isShowItem = (item: ProjectShowRef | ShowRef) => (item.type || "show") === "show"

/** same as clicking on it in the event list (ShowButton.svelte). Returns false if it's already open */
export function openFlowItem(item: ProjectShowRef, index: number) {
    const current = get(activeShow)
    if (current?.index === index && current.id === item.id) return false

    // the selected slides are positions in the previous show
    if (get(selected).id === "slide" || get(selected).id === "group") deselect()

    const type = item.type || "show"
    if (type === "section") activeShow.set({ ...item, index })
    else {
        const newShow: ShowRef = { id: item.id, type, index }
        if (item.name && type !== "show") newShow.name = item.name
        if (item.data) newShow.data = item.data
        activeShow.set(newShow)
    }

    // open the arrangement right away, so a click uses the correct slides
    if (type === "show" && get(showsCache)[item.id]) swichProjectItem(index, item.id)

    if (type === "image" || type === "video") activeEdit.set({ id: item.id, type: "media", items: [] })
    else if (get(activeEdit).id) activeEdit.set({ type: "show", slide: 0, items: [], showId: item.id })

    return true
}
