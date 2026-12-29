import type { Display } from "electron"
import { get } from "svelte/store"
import { uid } from "uid"
import { OUTPUT } from "../../../../types/Channels"
import type { Output, Outputs } from "../../../../types/Output"
import { ARRANGEMENT_LIMITS, DEFAULT_BLEND, getOutputCount, getScreenOutputs, type Arrangement, type ArrangementType, type Bounds, type EdgeBlend, type ScreenOutput } from "../../../../types/ScreenLayout"
import { currentOutputSettings, os, outputs, stageShows, toggleOutputEnabled } from "../../../stores"
import { translateText } from "../../../utils/language"
import { send } from "../../../utils/request"
import { clone, keysToID, sortByName } from "../../helpers/array"
import { addOutput, areScreensBelowApps, isOnDisplay, toggleOutputs } from "../../helpers/output"
import { areScreensOn, type ScreenGroup } from "../../menuBar/menuBar"

export type ScreenKind = "display" | "placeholder" | "ndi" | ArrangementType

const getGroup = (screen: Output): ScreenGroup => (screen.stageOutput ? "stage" : "audience")
export const isArrangement = (kind: string): kind is ArrangementType => kind in ARRANGEMENT_LIMITS

// DISPLAYS

const contains = (area: Bounds, x: number, y: number) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height

/** the display an output is on (it can fill just a part of it) */
export function getDisplay(output: ScreenOutput, displays: Display[]): Display | null {
    if (output.placeholder) return null
    const { x, y, width, height } = output.bounds
    return displays.find((a) => contains(a.bounds, x + width / 2, y + height / 2)) || null
}

const isAppDisplay = (display: Display) => contains(display.bounds, window.screenX, window.screenY)

/** displays that are not used by the app window or a screen */
export function getFreeDisplays(displays: Display[], list: Outputs = get(outputs)): Display[] {
    const used = Object.values(list)
        .filter((a) => a.enabled && !a.invisible)
        .flatMap((a) => getScreenOutputs(a).map((output) => getDisplay(output, displays)?.id))
    return displays.filter((a) => !isAppDisplay(a) && !used.includes(a.id))
}

export function getDisplayName(display: Display, displays: Display[]) {
    return display.label || `${translateText("screen_configuration.display")} ${displays.indexOf(display) + 1}`
}

export function getOutputName(screen: Output, output: ScreenOutput, displays: Display[]) {
    if (output.placeholder) return output.name || translateText("screen_configuration.placeholder")
    if (screen.ndi && screen.invisible) return getNdiName(screen)
    if (screen.invisible) return translateText("screen_configuration.other_output")
    const display = getDisplay(output, displays)
    return display ? getDisplayName(display, displays) : translateText("screen_configuration.no_output")
}

export const getNdiName = (screen: Output) => screen.ndiData?.name || `Hope UC Studio NDI${screen.name ? ` - ${screen.name}` : ""}`

const fromDisplay = (display: Display): ScreenOutput => {
    const { x, y, width, height } = display.bounds
    return { bounds: { x, y, width, height }, screen: display.id.toString(), placeholder: false }
}

function newPlaceholder(taken: string[]): ScreenOutput {
    const names = [...taken, ...Object.values(get(outputs)).flatMap((a) => getScreenOutputs(a).map((output) => output.name))]
    let n = 1
    const name = () => `${translateText("screen_configuration.placeholder")} - ${n}`
    while (names.includes(name())) n++
    return { name: name(), bounds: { x: 0, y: 0, width: 1920, height: 1080 }, screen: null, placeholder: true }
}

// OUTPUT TARGET

const SPLITS = [
    [1, 1],
    [2, 1],
    [2, 2],
    [3, 1]
]
/** the parts of a display that an output can fill, for boxes that split one signal over several displays */
export const TARGETS = SPLITS.flatMap(([columns, rows]) => Array.from({ length: columns * rows }, (_, i) => ({ id: `${columns}x${rows}_${i + 1}`, columns, rows, index: i })))

export function getTargetBounds(targetId: string, display: Bounds): Bounds | null {
    const target = TARGETS.find((a) => a.id === targetId)
    if (!target) return null
    const width = Math.round(display.width / target.columns)
    const height = Math.round(display.height / target.rows)
    return { x: display.x + (target.index % target.columns) * width, y: display.y + Math.floor(target.index / target.columns) * height, width, height }
}

export function getTarget(bounds: Bounds, display: Bounds): string {
    const keys = ["x", "y", "width", "height"] as const
    return TARGETS.find(({ id }) => keys.every((key) => Math.abs(getTargetBounds(id, display)![key] - bounds[key]) <= 1))?.id || "custom"
}

// CHANGE

/** the app's windows are told about everything but the content */
function sendScreen(id: string) {
    const screen = get(outputs)[id]
    if (!screen?.enabled) return
    if (!screen.placeholder) send(OUTPUT, ["UPDATE_BOUNDS"], { ...screen, id })
    send(OUTPUT, ["UPDATE_LAYOUT"], { ...screen, id })
}

export function updateScreen(id: string, values: Partial<Output>) {
    if (!get(outputs)[id]) return
    outputs.update((a) => ({ ...a, [id]: { ...a[id], ...values } }))
}

/** change one of the outputs of a screen */
export function updateScreenOutput(id: string, index: number, values: Partial<ScreenOutput>) {
    const screen = get(outputs)[id]
    if (!screen) return

    const wasPlaceholder = !!getScreenOutputs(screen)[index]?.placeholder
    if (index === 0) {
        const { name, ...rest } = values
        updateScreen(id, { ...rest, ...(name === undefined ? {} : { outputName: name }) })
    } else {
        if (!screen.arrangement) return
        updateScreen(id, { arrangement: { ...screen.arrangement, outputs: screen.arrangement.outputs.map((a, i) => (i === index - 1 ? { ...a, ...values } : a)) } })
    }

    sendScreen(id)
    if (values.placeholder !== undefined && values.placeholder !== wasPlaceholder) refreshVisible(id)
}

export function updateArrangement(id: string, values: Partial<Arrangement>) {
    const arrangement = get(outputs)[id]?.arrangement
    if (!arrangement) return
    updateScreen(id, { arrangement: { ...arrangement, ...values } })
    sendScreen(id)
}

export function updateBlend(id: string, index: number, values: Partial<EdgeBlend>) {
    const arrangement = get(outputs)[id]?.arrangement
    if (!arrangement) return
    const blends = Array.from({ length: arrangement.columns - 1 }, (_, i) => ({ ...DEFAULT_BLEND, ...arrangement.blends?.[i], ...(i === index ? values : {}) }))
    updateArrangement(id, { blends })
}

/** show or hide its windows, after an output was connected or disconnected */
function refreshVisible(id: string) {
    const screen = get(outputs)[id]
    if (screen?.enabled && areOthersOn(id)) toggleOutputs([id], { state: true })
}

/** are the screens of the same group turned on */
function areOthersOn(id: string) {
    const list = get(outputs)
    const group = getGroup(list[id])
    return areScreensOn(group) || areScreensOn(group, Object.fromEntries(Object.entries(list).filter(([key]) => key !== id)))
}

/** a window has to be made again when it is no longer on a display */
export function setOutputKind(id: string, index: number, kind: string, displays: Display[]) {
    const screen = get(outputs)[id]
    if (!screen) return

    if (kind === "ndi") {
        updateScreen(id, { ndi: true, ndiData: screen.ndiData || {}, invisible: true, transparent: true, placeholder: false })
        recreate(id)
        return
    }

    const display = displays.find((a) => a.id.toString() === kind)
    const output = display ? fromDisplay(display) : kind === "placeholder" ? newPlaceholder([]) : null
    if (!output) return

    const wasNdi = index === 0 && screen.invisible
    if (wasNdi) updateScreen(id, { ndi: false, invisible: false, transparent: false })
    if (kind === "placeholder") {
        const { width, height } = getScreenOutputs(screen)[index].bounds
        output.bounds = { ...output.bounds, width, height }
    }

    updateScreenOutput(id, index, output)
    if (wasNdi) recreate(id)
}

export function recreate(id: string) {
    const screen = get(outputs)[id]
    if (!screen?.enabled) return
    send(OUTPUT, ["CREATE"], { ...screen, id })
    if (!isOnDisplay(screen) || !areOthersOn(id)) return
    // the old window has to close first
    setTimeout(() => get(outputs)[id]?.enabled && toggleOutputs([id], { state: true }), 500)
}

/** let other apps (e.g. a Keynote presentation) be shown over the screens */
export function setScreensBelowApps(value: boolean) {
    const ids = Object.keys(get(outputs)).filter((id) => !get(outputs)[id].invisible && (get(outputs)[id].alwaysOnTop === false) !== value)
    ids.forEach((id) => {
        updateScreen(id, { alwaysOnTop: !value })
        if (!get(outputs)[id].enabled) return
        // macOS: another type of window
        if (get(os).platform === "darwin") recreate(id)
        else send(OUTPUT, ["SET_VALUE"], { id, key: "alwaysOnTop", value: !value })
    })
}

/** existing outputs are kept, and new ones are put on displays that are free */
export function setArrangement(id: string, type: "single" | ArrangementType, displays: Display[], size: { columns?: number; rows?: number } = {}) {
    const screen = get(outputs)[id]
    if (!screen) return

    if (type === "single") {
        updateScreen(id, { arrangement: undefined })
        sendScreen(id)
        refreshVisible(id)
        return
    }

    const current = screen.arrangement?.type === type ? screen.arrangement : null
    const { min, max } = ARRANGEMENT_LIMITS[type]
    const limit = (value: number) => Math.max(min, Math.min(max, value))
    const columns = limit(size.columns ?? current?.columns ?? 2)
    const rows = type === "grouped" ? limit(size.rows ?? current?.rows ?? 1) : 1

    const others = clone(screen.arrangement?.outputs || [])
    const free = getFreeDisplays(displays)
    const count = getOutputCount({ columns, rows }) - 1
    while (others.length < count) {
        const display = free.shift()
        others.push(display ? fromDisplay(display) : newPlaceholder(others.map((a) => a.name || "")))
    }

    updateScreen(id, { arrangement: { ...screen.arrangement, type, columns, rows, outputs: others.slice(0, count) } })
    sendScreen(id)
    refreshVisible(id)
}

// ADD

/** returns the id of the new screen (or nothing if a stage layout is needed first) */
export function addScreen(group: ScreenGroup, kind: ScreenKind, displays: Display[], displayId = ""): string {
    const layouts = sortByName(keysToID(get(stageShows)))
    if (group === "stage" && !layouts.length) return ""

    const display = kind === "display" ? displays.find((a) => a.id.toString() === displayId) : isArrangement(kind) ? getFreeDisplays(displays)[0] : null
    const { name, ...output } = display ? fromDisplay(display) : newPlaceholder([])
    const isOn = areScreensOn(group)
    toggleOutputEnabled.set(true) // disable preview output transitions (to prevent visual svelte bug)

    let id = ""
    if (group === "stage") {
        id = uid()
        outputs.update((a) => ({ ...a, [id]: { enabled: false, active: true, name: getFreeName(layouts[0].name || translateText("screen_configuration.stage")), color: "#555555", stageOutput: layouts[0].id, ...(areScreensBelowApps(a) ? { alwaysOnTop: false } : {}), ...output } }))
    } else {
        const style = Object.values(get(outputs)).find((a) => !a.stageOutput)?.style
        id = addOutput(false, style, false, translateText("screen_configuration.audience"))
    }

    updateScreen(id, { ...output, outputName: name, enabled: true, ...(kind === "ndi" ? { ndi: true, ndiData: {}, invisible: true, transparent: true, placeholder: false } : {}) })
    if (isArrangement(kind)) setArrangement(id, kind, displays)

    currentOutputSettings.set(id)
    send(OUTPUT, ["CREATE"], { ...get(outputs)[id], id })
    // it would cover the app if it is on the same display
    if (isOn && isOnDisplay(get(outputs)[id]) && !(display && isAppDisplay(display))) setTimeout(() => get(outputs)[id] && toggleOutputs([id], { state: true }), 100)

    return id
}

function getFreeName(name: string) {
    const names = Object.values(get(outputs)).map((a) => a.name)
    let n = 0
    while (names.includes(n ? `${name} ${n}` : name)) n++
    return n ? `${name} ${n}` : name
}

export function setScreenEnabled(id: string, enabled: boolean) {
    const showNow = enabled && areOthersOn(id)
    toggleOutputEnabled.set(true)

    setTimeout(() => {
        if (!get(outputs)[id]) return
        updateScreen(id, { enabled, ...(enabled ? {} : { hideFromPreview: false }) })

        if (!enabled) return send(OUTPUT, ["REMOVE"], { id })
        send(OUTPUT, ["CREATE"], { ...get(outputs)[id], id })
        if (showNow && isOnDisplay(get(outputs)[id])) toggleOutputs([id], { state: true })
    }, 100)
}

// IDENTIFY

function getRatio(width: number, height: number): string {
    const divide = (a: number, b: number): number => (b ? divide(b, a % b) : a)
    const by = divide(width, height)
    return width / by > 100 ? `${(width / height).toFixed(2)}:1` : `${width / by}:${height / by}`
}

/** shows on each display what is on it */
export function identify(type: "screens" | "outputs", displays: Display[]) {
    const screens = Object.values(get(outputs)).filter((a) => a.enabled && !a.invisible)
    const list = screens.flatMap((screen) =>
        getScreenOutputs(screen).flatMap((output) => {
            const display = getDisplay(output, displays)
            if (!display) return []

            const { width, height } = output.bounds
            const size = `${width} x ${height} (${getRatio(width, height)})`
            const kind = translateText(`screen_configuration.${screen.arrangement?.type || "single"}`)
            const lines = type === "screens" ? [screen.name, `${translateText(`screen_configuration.${getGroup(screen)}`)} - ${kind}`, size] : [getDisplayName(display, displays), size, ...(display.displayFrequency ? [`${Math.round(display.displayFrequency)} Hz`] : [])]
            return [{ bounds: output.bounds, lines }]
        })
    )
    send(OUTPUT, ["IDENTIFY_SCREENS"], list)
    return list.length
}
