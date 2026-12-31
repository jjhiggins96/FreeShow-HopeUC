import { get } from "svelte/store"
import { uid } from "uid"
import type { Outputs } from "../../../types/Output"
import type { OutVisuals, VisualClip, VisualMood } from "../../../types/Visuals"
import { outLocked, outputs, visuals } from "../../stores"
import { newToast } from "../../utils/common"
import { clone } from "../helpers/array"
import { doesMediaExist, getExtension, getFileName, getMediaType, removeExtension } from "../helpers/media"
import { getActiveOutputs, getAllActiveOutputIds } from "../helpers/output"
import { clearBackground } from "../output/clear"
import { DEFAULT_FADE, getDefaultMoods, MOOD_COLORS } from "./visualsHelper"

// Visuals: looping backgrounds behind the words, that keep playing when the slide changes.
// A mood is a button that starts one of them.

export const getMoods = (data = get(visuals)): VisualMood[] => data.moods || getDefaultMoods()
export const getClips = (data = get(visuals)): VisualClip[] => data.clips || []
export const getFade = (data = get(visuals)) => data.fade ?? DEFAULT_FADE

export const getMoodClip = (mood: VisualMood, clips: VisualClip[]) => clips.find((a) => a.id === mood.layers[0])

/** what the first active screen is playing */
export function getLiveVisuals(updater: Outputs = get(outputs)): OutVisuals | null {
    const id = getActiveOutputs(updater, true, true, true)[0]
    return updater[id]?.out?.visuals || null
}

// PLAY

export async function playClip(clip: VisualClip, moodId = "") {
    if (get(outLocked)) return

    if (!(await doesMediaExist(clip.path))) {
        newToast("visuals.missing")
        return
    }

    // full screen videos (and their sound) are replaced
    getAllActiveOutputIds().forEach((id) => {
        const background = get(outputs)[id]?.out?.background
        if (background?.isStandalone || background?.muted === false) clearBackground(id)
    })

    const ids = getAllActiveOutputIds()
    const data: OutVisuals = { clipId: clip.id, moodId, path: clip.path, type: clip.type, startedAt: Date.now(), fade: getFade() * 1000 }

    outputs.update((a) => {
        ids.forEach((id) => {
            if (!a[id]) return
            const current = a[id].out?.visuals
            // no restart if it's already playing
            const startedAt = current?.path === clip.path ? current.startedAt : data.startedAt
            a[id].out = { ...a[id].out, visuals: { ...data, startedAt } }
        })
        return a
    })
}

export function playMood(mood: VisualMood) {
    const clip = getMoodClip(mood, getClips())
    if (clip) playClip(clip, mood.id)
    else newToast("visuals.mood_empty")
}

export function clearVisuals() {
    if (get(outLocked)) return

    const ids = getAllActiveOutputIds()
    if (!ids.some((id) => get(outputs)[id]?.out?.visuals)) return

    outputs.update((a) => {
        ids.forEach((id) => {
            if (a[id]?.out?.visuals) a[id].out!.visuals = null
        })
        return a
    })
}

// EDIT

export function addClips(paths: string[]) {
    const existing = getClips().map((a) => a.path)
    const clips: VisualClip[] = []

    paths.forEach((path) => {
        const type = getMediaType(getExtension(path))
        if ((type !== "video" && type !== "image") || existing.includes(path)) return
        clips.push({ id: uid(), name: removeExtension(getFileName(path)), path, type })
    })
    if (clips.length) visuals.update((a) => ({ ...a, clips: [...(a.clips || []), ...clips] }))
}

/** the file stays in the media bin */
export function removeClip(id: string) {
    visuals.update((a) => ({
        ...a,
        clips: getClips(a).filter((clip) => clip.id !== id),
        moods: getMoods(a).map((mood) => ({ ...mood, layers: mood.layers.filter((clipId) => clipId !== id) }))
    }))
}

export function updateMood(id: string, data: Partial<VisualMood>) {
    visuals.update((a) => ({ ...a, moods: getMoods(a).map((mood) => (mood.id === id ? { ...mood, ...data } : mood)) }))
}

export function addMood(name: string) {
    const moods = clone(getMoods())
    const color = MOOD_COLORS.find((a) => !moods.some((mood) => mood.color === a)) || MOOD_COLORS[0]
    const id = uid()
    visuals.update((a) => ({ ...a, moods: [...moods, { id, name, color, layers: [] }] }))
    return id
}

export function removeMood(id: string) {
    visuals.update((a) => ({ ...a, moods: getMoods(a).filter((mood) => mood.id !== id) }))
}

export function setFade(seconds: number) {
    visuals.update((a) => ({ ...a, fade: seconds }))
}
