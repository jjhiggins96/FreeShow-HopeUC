import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import type { ResumeData } from "../../types/Main"
import { setOutput, startSlideVideos, toggleOutputs } from "../components/helpers/output"
import { loadShows } from "../components/helpers/setShow"
import { VideoPlayer } from "../components/media/video/videoPlayer"
import { requestMain, sendMain } from "../IPC/main"
import { activeProject, activeShow, outputs, outputState, shows, version } from "../stores"
import { waitForStore } from "./common"
import { canResume, getLive } from "./resumeHelper"

// Switching to another version (an update, switching back, or one started from Terminal) closes the app.
// The next version then opens at the same place, with the same slide on the screens.
// Saved in the config file, as every version on the computer reads the same one.

export function saveForResume() {
    const item = get(activeShow)
    const live = getLive(get(outputs), (path, outputId) => VideoPlayer.getPlaying(path, [outputId])?.audio?.currentTime || 0)

    const value: ResumeData = {
        version: get(version),
        closedAt: Date.now(),
        project: get(activeProject),
        item: item?.id && item.index !== undefined ? { id: item.id, index: item.index } : null,
        screensOn: get(outputState)
            .filter((a) => a.active === true)
            .map((a) => a.id),
        live
    }
    sendMain(Main.SET_STORE_VALUE, { file: "config", key: "resume", value })
}

let resumeData: Promise<ResumeData | null> | null = null
/** null unless another version was closed moments ago */
export function getResumeData() {
    if (!resumeData) resumeData = readResumeData()
    return resumeData
}

async function readResumeData() {
    const [data, currentVersion] = await Promise.all([requestMain(Main.GET_STORE_VALUE, { file: "config", key: "resume" }), requestMain(Main.VERSION)])
    if (!data) return null

    // only once
    sendMain(Main.SET_STORE_VALUE, { file: "config", key: "resume", value: null })
    return canResume(data, currentVersion || "", Date.now()) ? (data as ResumeData) : null
}

let isContentResumed = false
export async function resumeLiveContent() {
    if (isContentResumed) return
    isContentResumed = true

    const data = await getResumeData()
    if (!data) return

    const live = Object.entries(data.live).filter(([id]) => get(outputs)[id])
    const showIds = live.map(([_, out]) => out.slide?.id || "").filter((id) => id && !id.startsWith("temp"))
    if (showIds.length) await waitForStore(shows, (a) => Object.keys(a).length > 0, 30000)
    const existing = [...new Set(showIds)].filter((id) => get(shows)[id])
    if (existing.length) await loadShows(existing)

    live.forEach(([id, out]) => {
        // something else has been started already
        if (get(outputs)[id]?.out?.slide || get(outputs)[id]?.out?.background || get(outputs)[id]?.out?.visuals || get(outputs)[id]?.out?.visualsEffect) return

        if (out.background) setOutput("background", out.background, false, id)

        // after the background, as that covers the visuals
        if (out.visuals || out.visualsEffect) {
            outputs.update((a) => {
                a[id].out = { ...a[id].out, visuals: out.visuals, visualsEffect: out.visualsEffect }
                return a
            })
        }

        const slide = out.slide
        if (slide && (slide.type === "pdf" || slide.id.startsWith("temp") || existing.includes(slide.id))) {
            // set directly, because setOutput would run the actions of the slide again
            outputs.update((a) => {
                a[id].out = { ...a[id].out, slide }
                return a
            })
            startSlideVideos(slide, id)
        }

        if (out.overlays?.length) setOutput("overlays", out.overlays, false, id, true)
        if (out.effects?.length) setOutput("effects", out.effects, false, id, true)
    })
}

/** has to be called after the output windows are created */
export async function resumeScreens() {
    const ids = (await getResumeData())?.screensOn.filter((id) => get(outputs)[id]?.enabled) || []
    // "autoStartup" keeps a screen from covering the app when no other display is connected
    if (ids.length) toggleOutputs(ids, { state: true, autoStartup: true })
}
