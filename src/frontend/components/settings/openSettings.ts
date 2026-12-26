import { derived, get } from "svelte/store"
import { activePage, activePopup, activeProfile, profiles } from "../../stores"
import { settingsTabs } from "../../values/tabs"
import { serviceMode } from "../main/serviceMode"

/** the active profile has no access to any of the settings pages */
export const settingsDisabled = derived([profiles, activeProfile], ([$profiles, $activeProfile]) => {
    const access = $profiles[$activeProfile || ""]?.access.settings
    return settingsTabs.every((id) => access?.[id] === "none")
})

/** "Settings…" in the macOS menu bar, which can be clicked at any time */
export function openSettings() {
    if (get(serviceMode) || get(settingsDisabled) || get(activePopup)) return
    activePage.set("settings")
}
