import { get, writable } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../../types/IPC/Main"
import type { Outputs } from "../../../types/Output"
import type { OutVisuals, VisualClip, VisualLayer, VisualLayerSettings, VisualMood } from "../../../types/Visuals"
import { requestMain } from "../../IPC/main"
import { outLocked, outputs, visuals } from "../../stores"
import { newToast } from "../../utils/common"
import { mediaBinUpdated } from "../drawer/media/mediaBin"
import { clone } from "../helpers/array"
import { doesMediaExist, getExtension, getFileName, getMediaType, removeExtension } from "../helpers/media"
import { getActiveOutputs, getAllActiveOutputIds } from "../helpers/output"
import { clearBackground } from "../output/clear"
import { DEFAULT_FADE, fillMoods, getDefaultMoods, getMoodLayers, getOutLayers, LAYERS, MOOD_COLORS, placeClip, sortReadyMade } from "./visualsHelper"

// Visuals: looping backgrounds behind the words, that keep playing when the slide changes.
// A mood is a button that starts one of them.

export const getMoods = (data = get(visuals)): VisualMood[] => data.moods || getDefaultMoods()
export const getClips = (data = get(visuals)): VisualClip[] => data.clips || []
export const getFade = (data = get(visuals)) => data.fade ?? DEFAULT_FADE

/** the clip of its lowest layer */
export const getMoodClip = (mood: VisualMood, clips: VisualClip[]) => getMoodLayers(mood).flatMap((layer) => clips.find((a) => a.id === layer?.clipId) || [])[0]

/** what the first active screen is playing */
export function getLiveVisuals(updater: Outputs = get(outputs)): OutVisuals | null {
    const id = getActiveOutputs(updater, true, true, true)[0]
    return updater[id]?.out?.visuals || null
}
export const getLiveLayers = (live: OutVisuals | null) => (live && !live.covered && live.layers) || EMPTY_LAYERS
const EMPTY_LAYERS = Array.from({ length: LAYERS }, () => null)

/** the layer that a clip is put into */
export const selectedLayer = writable(0)

// PLAY

export async function playClip(clip: VisualClip, layer = get(selectedLayer)) {
    if (get(outLocked)) return
    if (!(await doesMediaExist(clip.path))) {
        newToast("visuals.missing")
        return
    }

    const replacesBackground = !clip.isEffect && layer === 0
    updateLive((layers) => placeClip(layers, clip, layer), { moodId: clip.isEffect ? undefined : "", replacesBackground })
}

/** a mood is the whole look, so all layers are changed */
export async function playMood(mood: VisualMood) {
    if (get(outLocked)) return

    const clips = getClips()
    if (!getMoodClip(mood, clips)) {
        newToast("visuals.mood_empty")
        return
    }

    const layers = await Promise.all(
        getMoodLayers(mood).map(async (layer) => {
            const clip = clips.find((a) => a.id === layer?.clipId)
            if (!layer || !clip) return null
            if (await doesMediaExist(clip.path)) return layer
            newToast("visuals.missing")
            return null
        })
    )
    // the others can be shown without the missing one
    if (layers.some(Boolean)) updateLive(() => layers, { moodId: mood.id, replacesBackground: true })
}

type Layers = (VisualLayer | null)[]
function updateLive(change: (layers: Layers) => Layers, { moodId, replacesBackground = false }: { moodId?: string; replacesBackground?: boolean } = {}) {
    if (get(outLocked)) return

    const ids = getAllActiveOutputIds()
    const previous = new Map(ids.map((id) => [id, get(outputs)[id]?.out?.visuals]))

    // full screen videos (and their sound) are replaced
    if (replacesBackground) {
        ids.forEach((id) => {
            const background = get(outputs)[id]?.out?.background
            if (background?.isStandalone || background?.muted === false) clearBackground(id)
        })
    }

    const now = Date.now()
    const clips = getClips()
    outputs.update((a) => {
        ids.forEach((id) => {
            if (!a[id]) return
            const current = previous.get(id) || null
            const currentLayers = getLiveLayers(current)
            const layers = getOutLayers(change(currentLayers), clips, currentLayers, now)
            const isEmpty = !layers.some(Boolean)
            a[id].out = { ...a[id].out, visuals: isEmpty ? null : { moodId: moodId ?? (current?.covered ? "" : current?.moodId || ""), layers, fade: getFade() * 1000 } }
        })
        return a
    })
}

export function clearVisuals() {
    if (get(outLocked)) return

    const ids = getAllActiveOutputIds().filter((id) => get(outputs)[id]?.out?.visuals)
    if (!ids.length) return

    outputs.update((a) => {
        ids.forEach((id) => (a[id].out = { ...a[id].out, visuals: null }))
        return a
    })
}

// LAYERS (of what is live, or of a mood when setting it up)

export function changeLayers(moodId: string, change: (layers: Layers) => Layers) {
    if (!moodId) {
        updateLive(change)
        return
    }

    const mood = getMoods().find((a) => a.id === moodId)
    if (mood) updateMood(moodId, { layers: change(getMoodLayers(mood)) })
}

export function changeLayer(moodId: string, index: number, settings: VisualLayerSettings) {
    changeLayers(moodId, (layers) => layers.map((layer, i) => (layer && i === index ? { ...layer, ...settings } : layer)))
}

/** a new mood of what is live */
export function saveAsMood(name: string) {
    const layers = getLiveLayers(getLiveVisuals()).map((layer) => {
        if (!layer) return null
        const { path: _path, type: _type, startedAt: _startedAt, ...saved } = layer
        return saved
    })
    return addMood(name, layers)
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

/** the file stays in the media bin */
export function removeClip(id: string) {
    visuals.update((a) => ({
        ...a,
        clips: getClips(a).filter((clip) => clip.id !== id),
        moods: getMoods(a).map((mood) => ({ ...mood, layers: getMoodLayers(mood).map((layer) => (layer?.clipId === id ? null : layer)) }))
    }))
}

export function updateMood(id: string, data: Partial<VisualMood>) {
    visuals.update((a) => ({ ...a, moods: getMoods(a).map((mood) => (mood.id === id ? { ...mood, ...data } : mood)) }))
}

export function addMood(name: string, layers: VisualMood["layers"] = []) {
    const moods = clone(getMoods())
    const color = MOOD_COLORS.find((a) => !moods.some((mood) => mood.color === a)) || MOOD_COLORS[0]
    const id = uid()
    visuals.update((a) => ({ ...a, moods: [...moods, { id, name, color, layers }] }))
    return id
}

export function removeMood(id: string) {
    visuals.update((a) => ({ ...a, moods: getMoods(a).filter((mood) => mood.id !== id) }))
}

export function setFade(seconds: number) {
    visuals.update((a) => ({ ...a, fade: seconds }))
}
