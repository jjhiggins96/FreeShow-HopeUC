import { derived, get, writable } from "svelte/store"
import type { PlayerVideos } from "../../../types/Tabs"
import type { Outputs } from "../../../types/Output"
import { Main } from "../../../types/IPC/Main"
import { sendMain } from "../../IPC/main"
import { outputs, playerVideos, transitionData } from "../../stores"

// Websites are rendered in a hidden window that is kept open to preserve its state (scroll, login, page).
// It should only be heard while it's live in an output, and not muted.

/** websites muted by the user (reset once they are no longer live) */
export const mutedWebsites = writable<{ [id: string]: boolean }>({})

export function toggleWebsiteBackgroundMute(id: string) {
    mutedWebsites.update((a) => ({ ...a, [id]: !a[id] }))
}

export function getLiveWebsiteIds(allOutputs: Outputs, videos: PlayerVideos): string[] {
    const ids = Object.values(allOutputs)
        .filter((output) => output?.enabled)
        .map((output) => output.out?.background)
        .filter((background) => background?.type === "player" && videos[background.id || ""]?.type === "website")
        .map((background) => background!.id!)

    return [...new Set(ids)].sort()
}

let initialized = false
export function initWebsiteAudio() {
    if (initialized) return
    initialized = true

    // stringified so it only triggers when the list has changed
    const liveIds = derived([outputs, playerVideos], ([$outputs, $playerVideos]) => JSON.stringify(getLiveWebsiteIds($outputs, $playerVideos)))

    // unmute when no longer live, so it's not silent the next time it's shown
    liveIds.subscribe((idsString) => {
        const ids: string[] = JSON.parse(idsString)
        const muted = get(mutedWebsites)
        if (Object.keys(muted).every((id) => ids.includes(id))) return
        mutedWebsites.set(Object.fromEntries(Object.entries(muted).filter(([id]) => ids.includes(id))))
    })

    const audibleIds = derived([liveIds, mutedWebsites], ([$liveIds, $muted]) => JSON.stringify(JSON.parse($liveIds).filter((id: string) => !$muted[id])))
    let previousLiveIds = ""
    audibleIds.subscribe((idsString) => {
        // fade out together with the picture when cleared, but mute instantly
        const isMuteToggle = get(liveIds) === previousLiveIds
        previousLiveIds = get(liveIds)
        const fadeDuration = isMuteToggle ? 0 : (get(transitionData)?.media?.duration ?? 800)

        sendMain(Main.WEBSITE_AUDIO, { audibleIds: JSON.parse(idsString), fadeDuration })
    })
}
