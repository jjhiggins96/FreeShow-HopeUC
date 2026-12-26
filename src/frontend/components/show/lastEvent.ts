import { get } from "svelte/store"
import { activePage, activePopup, activeProfile, activeProject, activeShow, loadedState, profiles, projects, projectView, showRecentlyUsedProjects, special } from "../../stores"
import { waitForStore } from "../../utils/common"
import { getAccess } from "../../utils/profile"
import { sortByTimeNew, keysToID } from "../helpers/array"
import { loadShows } from "../helpers/setShow"
import { openProjectItem } from "./project"

// Open the last used event when the app starts (instead of the start page)

// stored right away, because opening an event doesn't count as an unsaved change
const STORAGE_KEY = "lastEvent"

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

    if (!get(activePopup)) openEvent(getLastEventId())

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

    // sections are skipped, because they can trigger actions
    const items = get(projects)[id].shows || []
    let index = items.findIndex((a) => (a.type || "show") === "show")
    if (index < 0) index = items.findIndex((a) => a.type === "image" || a.type === "video" || a.type === "pdf")
    if (index < 0) return

    if ((items[index].type || "show") === "show") {
        await loadShows([items[index].id])
        if (get(activeShow) || get(activeProject) !== id) return
        startupShowId = items[index].id
    }

    openProjectItem(id, index)
}
