import { get } from "svelte/store"
import { uid } from "uid"
import { activeShow, newArrangement, outputs, showsCache } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { confirmCustom } from "../../utils/popup"
import { deleteAction, duplicate } from "../helpers/clipboard"

/** copy the current arrangement, and show the groups so it can be changed */
export function createArrangement({ name = "", newId = uid() }: { name?: string; newId?: string } = {}) {
    duplicate({ id: "layout", data: [{ name, newId }] })

    const showId = get(activeShow)?.id
    if (showId) newArrangement.set({ showId, layoutId: newId })
}

/** delete an arrangement of the opened show, the slides are kept */
export async function deleteArrangement(layoutId: string) {
    const showId = get(activeShow)?.id || ""
    const canDelete = () => {
        const layouts = get(showsCache)[showId]?.layouts || {}
        return !!layouts[layoutId] && Object.keys(layouts).length > 1 && get(activeShow)?.id === showId
    }
    if (!canDelete()) return

    // the slide would disappear from the screens
    if (isArrangementLive(showId, layoutId)) {
        newToast("toast.arrangement_live")
        return
    }

    const name = (get(showsCache)[showId].layouts[layoutId].name || "—").replaceAll("<", "&lt;")
    if (!(await confirmCustom(`${translateText("popup.delete_show_confirmation")} <b>${name}</b>?<br>${translateText("show.delete_arrangement_tip")}`))) return
    if (!canDelete() || isArrangementLive(showId, layoutId)) return

    deleteAction({ id: "layout", data: [layoutId] })
    if (get(newArrangement)?.layoutId === layoutId) newArrangement.set(null)
}

function isArrangementLive(showId: string, layoutId: string) {
    return Object.values(get(outputs)).some((a) => a.out?.slide?.id === showId && a.out.slide.layout === layoutId)
}
