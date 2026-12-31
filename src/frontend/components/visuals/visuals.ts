import { get } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../../types/IPC/Main"
import type { Outputs } from "../../../types/Output"
import type { OutVisuals, VisualClip, VisualMood } from "../../../types/Visuals"
import { requestMain } from "../../IPC/main"
import { outLocked, outputs, visuals } from "../../stores"
import { newToast } from "../../utils/common"
import { mediaBinUpdated } from "../drawer/media/mediaBin"
import { clone } from "../helpers/array"
import { doesMediaExist, getExtension, getFileName, getMediaType, removeExtension } from "../helpers/media"
import { getActiveOutputs, getAllActiveOutputIds } from "../helpers/output"
import { clearBackground } from "../output/clear"
import { DEFAULT_FADE, fillMoods, getDefaultMoods, MOOD_COLORS, sortReadyMade } from "./visualsHelper"

// Visuals: looping backgrounds behind the words, that keep playing when the slide changes.
// A mood is a button that starts one of them.

export const getMoods = (data = get(visuals)): VisualMood[] => data.moods || getDefaultMoods()
export const getClips = (data = get(visuals)): VisualClip[] => data.clips || []
export const getFade = (data = get(visuals)) => data.fade ?? DEFAULT_FADE

export const getMoodClip = (mood: VisualMood, clips: VisualClip[]) => clips.find((a) => !a.isEffect && mood.layers.includes(a.id))
export const getMoodEffect = (mood: VisualMood, clips: VisualClip[]) => clips.find((a) => a.isEffect && mood.layers.includes(a.id))

/** what the first active screen is playing */
export function getLiveVisuals(updater: Outputs = get(outputs)): OutVisuals | null {
    return updater[getScreenId(updater)]?.out?.visuals || null
}
export function getLiveEffect(updater: Outputs = get(outputs)): OutVisuals | null {
    return updater[getScreenId(updater)]?.out?.visualsEffect || null
}
const getScreenId = (updater: Outputs) => getActiveOutputs(updater, true, true, true)[0]

// PLAY

/** an effect goes on top of what is playing, and is removed by playing it again */
export async function playClip(clip: VisualClip) {
    if (!clip.isEffect) return play({ visuals: clip })

    const live = getLiveEffect()
    play({ visualsEffect: live?.clipId === clip.id && !live.covered ? null : clip })
}

/** a mood is the whole look, so the effect of the previous one is removed */
export function playMood(mood: VisualMood) {
    const clip = getMoodClip(mood, getClips())
    if (clip) play({ visuals: clip, visualsEffect: getMoodEffect(mood, getClips()) || null }, mood.id)
    else newToast("visuals.mood_empty")
}

type PlayData = { visuals?: VisualClip; visualsEffect?: VisualClip | null }
async function play(clips: PlayData, moodId = "") {
    if (get(outLocked)) return

    // the background can be shown without its effect
    if (clips.visuals && !(await doesMediaExist(clips.visuals.path))) return newToast("visuals.missing")
    if (clips.visualsEffect && !(await doesMediaExist(clips.visualsEffect.path))) {
        newToast("visuals.missing")
        if (!clips.visuals) return
        clips.visualsEffect = null
    }

    // full screen videos (and their sound) are replaced
    if (clips.visuals) {
        getAllActiveOutputIds().forEach((id) => {
            const background = get(outputs)[id]?.out?.background
            if (background?.isStandalone || background?.muted === false) clearBackground(id)
        })
    }

    const ids = getAllActiveOutputIds()
    const now = Date.now()
    const fade = getFade() * 1000

    outputs.update((a) => {
        ids.forEach((id) => {
            if (!a[id]) return
            const out = { ...a[id].out }
            ;(["visuals", "visualsEffect"] as const).forEach((key) => {
                const clip = clips[key]
                if (clip === undefined) return
                // no restart if it's already playing
                const startedAt = out[key]?.path === clip?.path ? out[key]?.startedAt || now : now
                out[key] = clip && { clipId: clip.id, moodId, path: clip.path, type: clip.type, startedAt, fade }
            })
            a[id].out = out
        })
        return a
    })
}

export function clearVisuals() {
    if (get(outLocked)) return

    const isPlaying = (id: string) => !!(get(outputs)[id]?.out?.visuals || get(outputs)[id]?.out?.visualsEffect)
    const ids = getAllActiveOutputIds().filter(isPlaying)
    if (!ids.length) return

    outputs.update((a) => {
        ids.forEach((id) => (a[id].out = { ...a[id].out, visuals: null, visualsEffect: null }))
        return a
    })
}

// EDIT

export function addClips(paths: string[], isEffect = false) {
    const existing = getClips().map((a) => a.path)
    const clips: VisualClip[] = []

    paths.forEach((path) => {
        const type = getMediaType(getExtension(path))
        if ((type !== "video" && type !== "image") || existing.includes(path)) return
        clips.push({ id: uid(), name: removeExtension(getFileName(path)), path, type, ...(isEffect ? { isEffect } : {}) })
    })
    if (clips.length) visuals.update((a) => ({ ...a, clips: [...(a.clips || []), ...clips] }))
}

/** the clips that come with the app, and a look for each of the first moods that is still empty */
export async function addReadyMade() {
    const files = await requestMain(Main.ADD_READY_MADE_VISUALS, undefined, undefined, 120_000)
    if (!files?.backgrounds.length) {
        newToast("media.bin_failed")
        return
    }

    addClips(sortReadyMade(files.backgrounds))
    addClips(sortReadyMade(files.effects), true)

    visuals.update((a) => {
        const paths = [...files.backgrounds, ...files.effects]
        const added = getClips(a).filter((clip) => paths.includes(clip.path))
        return { ...a, readyMade: true, moods: fillMoods(getMoods(a), getClips(a), added) }
    })
    mediaBinUpdated.update((a) => a + 1)
}

/** changes one layer of the mood, and removes the effect if it already had it */
export function setMoodClip(id: string, clip: VisualClip) {
    const mood = getMoods().find((a) => a.id === id)
    if (!mood) return

    const background = clip.isEffect ? getMoodClip(mood, getClips()) : clip
    const currentEffect = getMoodEffect(mood, getClips())
    const effect = !clip.isEffect ? currentEffect : currentEffect?.id === clip.id ? undefined : clip
    updateMood(id, { layers: [background, effect].flatMap((a) => (a ? [a.id] : [])) })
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
