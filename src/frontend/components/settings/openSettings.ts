import { derived, get } from "svelte/store"
import { activePage, activePopup, activeProfile, calendarOpen, profiles, settingsTab } from "../../stores"
import type { SettingsTabs } from "../../../types/Tabs"
import { settingsTabs } from "../../values/tabs"
import { setDrawerTabData } from "../helpers/historyHelpers"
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

    calendarOpen.set(false)
    activePage.set("settings")
}

/** the calendar is shown in place of the settings page (opened from "General") */
export function openCalendar(type: "event" | "action" = "event") {
    if (get(serviceMode)) return

    setDrawerTabData("calendar", type)
    calendarOpen.set(true)
    activePage.set("settings")
}
