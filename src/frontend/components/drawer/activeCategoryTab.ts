import { derived } from "svelte/store"
import type { DrawerTabIds } from "../../../types/Tabs"
import { activeDrawerTab, activePage, calendarOpen } from "../../stores"

// The categories list is shared by the drawer tabs, and the Bibles page, Themes page & calendar (which have no drawer)

export const activeCategoryTab = derived([activePage, activeDrawerTab, calendarOpen], ([$activePage, $activeDrawerTab, $calendarOpen]): DrawerTabIds => {
    if ($activePage === "scripture") return "scripture"
    if ($activePage === "themes") return "templates"
    if ($activePage === "settings" && $calendarOpen) return "calendar"
    return $activeDrawerTab
})
