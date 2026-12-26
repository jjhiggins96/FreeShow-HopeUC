import { derived, get } from "svelte/store"
import type { TopViews } from "../../../types/Tabs"
import { activeDrawerTab, activePage, focusMode, special } from "../../stores"

// Service mode: a locked-down presenting view for volunteers.
// Keeps the app on the presenting page, hides editing tools, and needs a PIN (if set) to exit.

export const serviceMode = derived(special, ($special) => !!$special?.serviceMode)

/** drawer tabs a volunteer can use during a service */
export const SERVICE_MODE_DRAWER_TABS = ["shows", "media", "overlays"]

/** pages a volunteer can use during a service (blocks edit, stage, draw and settings) */
const SERVICE_MODE_PAGES: TopViews[] = ["show", "scripture"]

export function hasServiceModePin() {
    return !!get(special).serviceModePin
}

export function enterServiceMode() {
    special.update((a) => ({ ...a, serviceMode: true }))
    activePage.set("show")
    focusMode.set(true)
}

/** returns false if the PIN is wrong */
export function exitServiceMode(pin = "") {
    const savedPin = get(special).serviceModePin || ""
    if (savedPin && pin !== savedPin) return false

    special.update((a) => {
        delete a.serviceMode
        return a
    })
    focusMode.set(false)
    return true
}

/** show the whole service order again (after opening a song that isn't in it) */
export function showServiceOrder() {
    activePage.set("show")
    focusMode.set(true)
}

let initialized = false
export function initServiceMode() {
    if (initialized) return
    initialized = true

    let wasActive = false
    special.subscribe((a) => {
        const active = !!a?.serviceMode
        if (active && !wasActive) {
            // also runs when the app starts in service mode
            if (get(activePage) !== "show") activePage.set("show")
            focusMode.set(true)
            if (!SERVICE_MODE_DRAWER_TABS.includes(get(activeDrawerTab))) activeDrawerTab.set("shows")
        }
        wasActive = active
    })

    // keep volunteers on the presenting pages
    activePage.subscribe((page) => {
        if (get(serviceMode) && !SERVICE_MODE_PAGES.includes(page)) activePage.set("show")
    })

    activeDrawerTab.subscribe((tab) => {
        if (get(serviceMode) && tab && !SERVICE_MODE_DRAWER_TABS.includes(tab)) activeDrawerTab.set("shows")
    })
}
