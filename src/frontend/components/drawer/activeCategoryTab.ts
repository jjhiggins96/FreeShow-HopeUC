import { derived } from "svelte/store"
import type { DrawerTabIds } from "../../../types/Tabs"
import { activeDrawerTab, activePage } from "../../stores"

// The categories list is shared by the drawer tabs and the Bibles page (which has no drawer)

export const activeCategoryTab = derived([activePage, activeDrawerTab], ([$activePage, $activeDrawerTab]): DrawerTabIds => ($activePage === "scripture" ? "scripture" : $activeDrawerTab))
