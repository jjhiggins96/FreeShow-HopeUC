import { derived, get } from "svelte/store"
import { activePage, activePopup, activeProfile, currentOutputSettings, profiles, screenOptions, settingsFocused, settingsTab, settingsWindow, special } from "../../stores"
import type { SettingsTabs } from "../../../types/Tabs"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { promptCustom } from "../../utils/popup"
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
    if (get(activePopup)) return
    // the way out has to be there for every profile
    if (get(serviceMode)) return openWindow("volunteer")
    if (get(settingsDisabled)) return

    if (tab) {
        if (get(profiles)[get(activeProfile) || ""]?.access.settings?.[tab] === "none") return
        settingsTab.set(tab)
    }
    screenOptions.set(false)

    openWindow("settings")
}

/** theme, window, NDI, Blackmagic etc. of one screen (inside of "Screens") */
export function openScreenOptions(outputId = "") {
    if (outputId) currentOutputSettings.set(outputId)
    openSettings("display_settings")
    if (get(settingsWindow) === "settings" && get(settingsTab) === "display_settings") screenOptions.set(true)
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

/** set up what each screen shows */
export function openLooks() {
    if (get(serviceMode) || get(activePopup)) return
    if (get(profiles)[get(activeProfile) || ""]?.access.settings?.looks === "none") return

    openWindow("looks")
}

/** rarely needed, and includes a full reset: asks for the service mode PIN (if set), and is not listed in the settings */
export async function openAdvancedSettings() {
    if (get(serviceMode) || get(activePopup)) return
    if (get(profiles)[get(activeProfile) || ""]?.access.settings?.other === "none") return

    const pin = get(special).serviceModePin
    if (pin) {
        const value = await promptCustom(translateText("service_mode.enter_pin"), "password")
        if (!value) return
        if (value !== pin) {
            newToast("service_mode.wrong_pin")
            return
        }
    }

    openWindow("advanced")
}

function openWindow(id: "settings" | "calendar" | "screens" | "looks" | "advanced" | "volunteer") {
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
        openWindow(get(serviceMode) ? "volunteer" : "settings")
    })

    // turned on in the settings, or off in the window shown in place of them
    serviceMode.subscribe(() => settingsWindow.set(null))

    // another profile might not have access
    activeProfile.subscribe((id) => {
        if (id === null) settingsWindow.set(null)
    })
}
