import { get } from "svelte/store"
import { REMOTE } from "../../../types/Channels"
import type { ClientMessage } from "../../../types/Socket"
import type { VisualsRemoteState } from "../../../types/VisualsRemote"
import { connections, outLocked, outputs, serverData, visuals } from "../../stores"
import { setConnectedState } from "../../utils/sendData"
import { getBase64Path, mediaSize } from "../helpers/media"
import { getActiveOutputs } from "../helpers/output"
import { changeCell, changeLayer, clearLayer, clearVisuals, getClips, getGrid, getLiveLayers, getLiveVisuals, getMaster, getMoods, moveFader, playCell, playColumn, playMood, toggleBlack } from "./visuals"
import { getColumnClip, getColumnName, getLayerName, getValidClipSettings, getValidLayerSettings } from "./visualsGrid"

// The iPad & phone page (src/server/visuals). It uses the connection and password of RemoteShow,
// but gets none of the songs, and never changes what is open on the computer.

export const VISUALS_PAGE = "visuals"

export function getRemoteState(): VisualsRemoteState {
    const { layers, columns, clips } = getGrid()
    const live = getLiveVisuals()

    const columnsWithClips = columns.map((a, i) => ({ id: a.id, number: i + 1, name: getColumnName(a, i), label: a.name || getColumnClip(a, layers, clips)?.name || "", color: (a.isMood && a.color) || "", cells: Object.fromEntries(Object.entries(a.cells || {}).filter(([layerId, cell]) => layers.some((layer) => layer.id === layerId) && clips.some((clip) => clip.id === cell.clipId))) })).filter((a) => Object.keys(a.cells).length)
    const usedClips = columnsWithClips.flatMap((a) => Object.values(a.cells).map((cell) => cell.clipId))

    return {
        moods: getMoods().map((a) => ({ id: a.id, name: getColumnName(a, columns.indexOf(a)), color: a.color, clipId: getColumnClip(a, layers, clips)?.id || "" })),
        layers: layers.map((a) => ({ ...a, name: getLayerName(a, layers) })),
        columns: columnsWithClips,
        clips: Object.fromEntries(clips.filter((a) => usedClips.includes(a.id)).map((a) => [a.id, a.name])),
        live: {
            moodId: (live && !live.covered && live.moodId) || "",
            layers: Object.fromEntries(getLiveLayers(live).flatMap(({ id, clip }) => (clip ? [[id, { columnId: clip.columnId, clipId: clip.clipId }]] : [])))
        },
        playing: !!live,
        master: getMaster(live).level,
        black: getMaster(live).black,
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

const getId = (value: any) => (typeof value === "string" ? value : "")
const getCellIds = (data: any) => ({ layerId: getId(data?.layerId), columnId: getId(data?.columnId) })

export const receiveVisuals = {
    VISUALS_MOOD: (msg: ClientMessage) => {
        if (getMoods().some((a) => a.id === msg.data)) playMood(msg.data)
    },
    VISUALS_CELL: (msg: ClientMessage) => {
        playCell(getCellIds(msg.data))
    },
    VISUALS_COLUMN: (msg: ClientMessage) => {
        playColumn(getId(msg.data))
    },
    VISUALS_MASTER: (msg: ClientMessage) => {
        const { opacity } = getValidLayerSettings(msg.data?.settings)
        if (opacity !== undefined) moveFader("master", opacity)
    },
    VISUALS_CLEAR_LAYER: (msg: ClientMessage) => {
        clearLayer(getId(msg.data))
    },
    VISUALS_LAYER: (msg: ClientMessage) => {
        if (!get(outLocked)) changeLayer(getId(msg.data?.layerId), getValidLayerSettings(msg.data?.settings))
    },
    VISUALS_CLIP: (msg: ClientMessage) => {
        if (!get(outLocked)) changeCell(getCellIds(msg.data), getValidClipSettings(msg.data?.settings))
    },
    VISUALS_FADE_OUT: () => {
        clearVisuals()
    },
    VISUALS_BLACK: (msg: ClientMessage) => {
        if (msg.data === "fade" || msg.data === "cut") toggleBlack(msg.data)
    },
    VISUALS_THUMBNAIL: async (msg: ClientMessage) => {
        const clip = getClips().find((a) => a.id === msg.data)
        if (clip) reply(msg.id, "VISUALS_THUMBNAIL", { id: clip.id, image: await getBase64Path(clip.path, mediaSize.slideSize) })
    }
}
