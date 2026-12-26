import { derived, get } from "svelte/store"
import { activePage, activePopup, activeProfile, profiles, settingsTab } from "../../stores"
import type { SettingsTabs } from "../../../types/Tabs"
import { settingsTabs } from "../../values/tabs"
import { serviceMode } from "../main/serviceMode"

/** the active profile has no access to any of the settings pages */
export const settingsDisabled = derived([profiles, activeProfile], ([$profiles, $activeProfile]) => {
    const access = $profiles[$activeProfile || ""]?.access.settings
    return settingsTabs.every((id) => access?.[id] === "none")
})

/** from the macOS menu bar, which can be clicked at any time */
export function openSettings(tab: SettingsTabs | null = null) {
    if (get(serviceMode) || get(settingsDisabled) || get(activePopup)) return

    if (tab) {
        if (get(profiles)[get(activeProfile) || ""]?.access.settings?.[tab] === "none") return
        settingsTab.set(tab)
    }

    activePage.set("settings")
}
