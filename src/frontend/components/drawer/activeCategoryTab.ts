import { derived } from "svelte/store"
import type { DrawerTabIds } from "../../../types/Tabs"
import { activeDrawerTab, activePage } from "../../stores"

// The categories list is shared by the drawer tabs, and the Bibles page & Themes page (which have no drawer)

export const activeCategoryTab = derived([activePage, activeDrawerTab], ([$activePage, $activeDrawerTab]): DrawerTabIds => {
    if ($activePage === "scripture") return "scripture"
    if ($activePage === "themes") return "templates"
    return $activeDrawerTab
})
