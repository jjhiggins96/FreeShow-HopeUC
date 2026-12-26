import { derived, get } from "svelte/store"
import { activePage, activePopup, activeProfile, profiles, settingsFocused, settingsTab, settingsWindow } from "../../stores"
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

    openWindow("settings")
}

/** the calendar is shown in place of the settings pages (opened from "General") */
export function openCalendar(type: "event" | "action" = "event") {
    if (get(serviceMode)) return

    setDrawerTabData("calendar", type)
    openWindow("calendar")
}

/** set up which display each screen is shown on */
export function openScreenConfiguration() {
    if (get(serviceMode) || get(activePopup)) return
    if (get(profiles)[get(activeProfile) || ""]?.access.settings?.display_settings === "none") return

    openWindow("screens")
}

function openWindow(id: "settings" | "calendar" | "screens") {
    settingsWindow.set(id)
    settingsFocused.set(true)
}

let initialized = false
export function initSettingsWindow() {
    if (initialized) return
    initialized = true

    // "settings" is not a page: open the window, and stay on the current page
    let currentPage = get(activePage)
    activePage.subscribe((page) => {
        if (page !== "settings") {
            currentPage = page
            return
        }

        activePage.set(currentPage === "settings" ? "show" : currentPage)
        if (!get(serviceMode)) openWindow("settings")
    })

    serviceMode.subscribe((active) => {
        if (active) settingsWindow.set(null)
    })

    // another profile might not have access
    activeProfile.subscribe((id) => {
        if (id === null) settingsWindow.set(null)
    })
}
