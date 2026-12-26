import { get, writable } from "svelte/store"
import { activePage, activePopup, activeProfile, activeProject, activeShow, loadedState, profiles, projects, projectView, showRecentlyUsedProjects, shows, special } from "../../stores"
import type { ProjectShowRef } from "../../../types/Projects"
import { waitForStore } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { sortByTimeNew, keysToID } from "../helpers/array"
import { loadShows } from "../helpers/setShow"
import { openProjectItem } from "./project"

// Open the last used event when the app starts (instead of the start page)

// stored right away, because opening an event doesn't count as an unsaved change
const STORAGE_KEY = "lastEvent"

/** the start page is hidden until the last event has been opened (or there is none) */
export const openingLastEvent = writable(true)

/** the show opened at startup, this should not trigger any "show opened" actions */
let startupShowId = ""
export function isOpenedOnStartup(showId: string) {
    const isStartup = !!startupShowId && startupShowId === showId
    startupShowId = ""
    return isStartup
}

export async function openLastEvent() {
    await waitForStore(loadedState, (a) => a.includes("synced_settings"), 8000)
    // a profile has to be chosen first
    await waitUntilProfileIsChosen()

    try {
        if (!get(activePopup)) await openEvent(getLastEventId())
    } finally {
        openingLastEvent.set(false)
    }

    activeProject.subscribe((id) => {
        if (id) localStorage.setItem(STORAGE_KEY, id)
    })
}

function waitUntilProfileIsChosen() {
    const hasProfiles = Object.keys(get(profiles)).some((a) => a !== "admin")
    if (!hasProfiles || get(activeProfile) !== null) return Promise.resolve()

    return new Promise<void>((resolve) => {
        const unsubscribe = activeProfile.subscribe((id) => {
            if (id === null) return
            setTimeout(() => {
                unsubscribe()
                resolve()
            })
        })
    })
}

function getLastEventId() {
    const access = getAccess("projects")
    const events = keysToID(get(projects)).filter((a) => !a.archived && access.global !== "none" && access[a.parent] !== "none")

    const lastUsed = sortByTimeNew(
        events.filter((a) => a.used),
        "used"
    ).reverse()[0]?.id
    return [localStorage.getItem(STORAGE_KEY), get(activeProject), lastUsed].find((id) => id && events.some((a) => a.id === id)) || ""
}

async function openEvent(id: string) {
    // something is already open, or the list of events is wanted
    if (!id || get(activeShow) || get(activePage) !== "show" || get(special).startupProjectsList) return

    showRecentlyUsedProjects.set(false)
    projectView.set(false)
    activeProject.set(id)

    const items = get(projects)[id].shows || []
    const isShow = (item: ProjectShowRef) => (item.type || "show") === "show"

    // a show opened before the list of shows is loaded would be marked as "not found"
    if (items.some(isShow)) await waitForStore(shows, (a) => Object.keys(a).length > 0, 30000)

    // sections are skipped, because they can trigger actions
    let index = items.findIndex((a) => isShow(a) && get(shows)[a.id])
    if (index < 0) index = items.findIndex((a) => a.type === "image" || a.type === "video" || a.type === "pdf")
    if (index < 0) return

    const item = items[index]
    if (isShow(item)) await loadShows([item.id])

    // something else was opened while loading
    if (get(activeShow) || get(activeProject) !== id || get(projectView)) return

    if (isShow(item)) startupShowId = item.id
    openProjectItem(id, index)
}
