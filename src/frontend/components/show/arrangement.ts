import { get } from "svelte/store"
import { uid } from "uid"
import { activeShow, newArrangement } from "../../stores"
import { duplicate } from "../helpers/clipboard"

/** copy the current arrangement, and show the groups so it can be changed */
export function createArrangement({ name = "", newId = uid() }: { name?: string; newId?: string } = {}) {
    duplicate({ id: "layout", data: [{ name, newId }] })

    const showId = get(activeShow)?.id
    if (showId) newArrangement.set({ showId, layoutId: newId })
}
