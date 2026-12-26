import { get } from "svelte/store"
import { activeDrawerTab, activePage, drawer, drawerOpenedInEdit } from "../../stores"
import { DEFAULT_DRAWER_HEIGHT } from "../../utils/common"
import { setDrawerTabData } from "../helpers/historyHelpers"
import { MEDIA_BIN_ID } from "./media/mediaBin"

/** height when only the tabs are visible */
export const CLOSED_DRAWER_HEIGHT = 40

/** open the bottom section with the media bin, or close it */
export function toggleMediaBin() {
    const hasDrawer = get(activePage) === "show" || get(activePage) === "edit"
    const { height, stored } = get(drawer)

    if (hasDrawer && height > CLOSED_DRAWER_HEIGHT) {
        drawer.set({ height: CLOSED_DRAWER_HEIGHT, stored: height })
        drawerOpenedInEdit.set(false)
        return
    }

    if (!hasDrawer) activePage.set("show")
    if (height <= CLOSED_DRAWER_HEIGHT) drawer.set({ height: Math.max(stored || 0, DEFAULT_DRAWER_HEIGHT), stored: null })
    if (get(activePage) === "edit") drawerOpenedInEdit.set(true)

    setDrawerTabData("media", MEDIA_BIN_ID)
    activeDrawerTab.set("media")
}
