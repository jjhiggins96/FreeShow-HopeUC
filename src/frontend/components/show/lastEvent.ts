import { get, writable } from "svelte/store"
import { activePage, activePopup, activeProfile, activeProject, activeShow, loadedState, profiles, projects, projectView, showRecentlyUsedProjects, shows } from "../../stores"
import type { ProjectShowRef } from "../../../types/Projects"
import { waitForStore } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { getResumeData } from "../../utils/resume"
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
    if (!isProfileChosen()) showMainWindow()
    await waitUntilProfileIsChosen()

    try {
        // other popups (like an update message) can be on top of the event
        if (get(activePopup) !== "initialize") await openEvent((await getResumeEventId()) || getLastEventId())
    } finally {
        openingLastEvent.set(false)
        showMainWindow()
    }

    activeProject.subscribe((id) => {
        if (id) localStorage.setItem(STORAGE_KEY, id)
    })
}

/** replace the loading screen with the app */
function showMainWindow() {
    // let the event render first
    setTimeout(() => window.api.send("OPENED"), 50)
}

function isProfileChosen() {
    const hasProfiles = Object.keys(get(profiles)).some((a) => a !== "admin")
    return !hasProfiles || get(activeProfile) !== null
}

function waitUntilProfileIsChosen() {
    if (isProfileChosen()) return Promise.resolve()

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

/** the event that was open in the version that was just closed */
async function getResumeEventId() {
    const id = (await getResumeData())?.project
    return id && get(projects)[id] ? id : ""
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
    // something is already open
    if (!id || get(activeShow) || get(activePage) !== "show") return

    showRecentlyUsedProjects.set(false)
    projectView.set(false)
    activeProject.set(id)

    const items = get(projects)[id].shows || []
    const isShow = (item: ProjectShowRef) => (item.type || "show") === "show"

    // a show opened before the list of shows is loaded would be marked as "not found"
    if (items.some(isShow)) await waitForStore(shows, (a) => Object.keys(a).length > 0, 30000)

    // sections are skipped, because they can trigger actions
    const lastItem = (await getResumeData())?.item
    let index = lastItem && items[lastItem.index]?.id === lastItem.id && (!isShow(items[lastItem.index]) || get(shows)[lastItem.id]) ? lastItem.index : -1
    if (index < 0) index = items.findIndex((a) => isShow(a) && get(shows)[a.id])
    if (index < 0) index = items.findIndex((a) => a.type === "image" || a.type === "video" || a.type === "pdf")
    if (index < 0) return

    const item = items[index]
    if (isShow(item)) await loadShows([item.id])

    // something else was opened while loading
    if (get(activeShow) || get(activeProject) !== id || get(projectView)) return

    if (isShow(item)) startupShowId = item.id
    openProjectItem(id, index)
}
