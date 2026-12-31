import { get } from "svelte/store"
import { REMOTE } from "../../../types/Channels"
import type { ClientMessage } from "../../../types/Socket"
import type { VisualsRemoteState } from "../../../types/VisualsRemote"
import { connections, outLocked, outputs, serverData, visuals } from "../../stores"
import { setConnectedState } from "../../utils/sendData"
import { getBase64Path, mediaSize } from "../helpers/media"
import { getActiveOutputs } from "../helpers/output"
import { clearVisuals, getClips, getLiveEffect, getLiveVisuals, getMoodClip, getMoods, playClip, playMood } from "./visuals"

// The iPad & phone page (src/server/visuals). It uses the connection and password of RemoteShow,
// but gets none of the songs, and never changes what is open on the computer.

export const VISUALS_PAGE = "visuals"

export function getRemoteState(): VisualsRemoteState {
    const clips = getClips()
    const live = getLiveVisuals()
    const effect = getLiveEffect()

    return {
        moods: getMoods()
            .map((a) => ({ id: a.id, name: a.name, color: a.color, clipId: getMoodClip(a, clips)?.id || "" }))
            .filter((a) => a.clipId),
        clips: clips.filter((a) => !a.isEffect).map((a) => ({ id: a.id, name: a.name })),
        effects: clips.filter((a) => a.isEffect).map((a) => ({ id: a.id, name: a.name })),
        live: live && !live.covered ? { clipId: live.clipId, moodId: live.moodId || "" } : null,
        liveEffect: effect && !effect.covered ? effect.clipId : "",
        playing: !!live || !!effect,
        locked: !!get(outLocked),
        outputId: getActiveOutputs(get(outputs), true, true, true)[0] || ""
    }
}

const reply = (id: string | undefined, channel: string, data: any) => window.api.send(REMOTE, { id, channel, data })

let listening = false
let lastSent = ""
function listen() {
    if (listening) return
    listening = true

    let timeout: NodeJS.Timeout | null = null
    const changed = () => {
        if (timeout) return
        // several stores often change at once
        timeout = setTimeout(() => {
            timeout = null
            const ids = Object.entries<any>(get(connections).REMOTE || {}).filter(([_, a]) => a.page === VISUALS_PAGE)
            if (!ids.length) return

            const state = getRemoteState()
            const str = JSON.stringify(state)
            if (str === lastSent) return
            lastSent = str
            ids.forEach(([id]) => reply(id, "VISUALS", state))
        }, 20)
    }

    visuals.subscribe(changed)
    outputs.subscribe(changed)
    outLocked.subscribe(changed)
}

/** the password is checked the same way (and with the same limit) as RemoteShow */
export function connectVisualsPage(msg: ClientMessage) {
    const pass = get(serverData)?.remote?.password || ""
    if (pass.length && msg.data?.password !== pass) return { id: msg.id, channel: "ERROR", data: { key: "wrongPass" } }

    const id = msg.id || ""
    setConnectedState("REMOTE", id, "entered", true)
    setConnectedState("REMOTE", id, "page", VISUALS_PAGE)
    listen()

    reply(id, "ACCESS", null)
    reply(id, "VISUALS", getRemoteState())
    return null
}

export const receiveVisuals = {
    VISUALS_MOOD: (msg: ClientMessage) => {
        const mood = getMoods().find((a) => a.id === msg.data)
        if (mood) playMood(mood)
    },
    VISUALS_CLIP: (msg: ClientMessage) => {
        const clip = getClips().find((a) => a.id === msg.data)
        if (clip) playClip(clip)
    },
    VISUALS_FADE_OUT: () => {
        clearVisuals()
    },
    VISUALS_THUMBNAIL: async (msg: ClientMessage) => {
        const clip = getClips().find((a) => a.id === msg.data)
        if (clip) reply(msg.id, "VISUALS_THUMBNAIL", { id: clip.id, image: await getBase64Path(clip.path, mediaSize.slideSize) })
    }
}
