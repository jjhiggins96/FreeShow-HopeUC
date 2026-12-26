import { derived, get } from "svelte/store"
import { uid } from "uid"
import type { Look, LookOutput, Looks } from "../../../types/Looks"
import { outputs, special, styles } from "../../stores"
import { clone } from "./array"
import { applyLook, DEFAULT_LOOK } from "./looks"
import { refreshOut } from "./output"

export const looks = derived(special, ($special) => ($special.looks || {}) as Looks)
export const activeLook = derived(special, ($special) => (($special.looks || {})[$special.activeLook] ? $special.activeLook : DEFAULT_LOOK) as string)

/** put a look on the screens */
export function setLook(id: string) {
    if (id !== DEFAULT_LOOK && !get(looks)[id]) return

    if (get(activeLook) !== id) special.update((a) => ({ ...a, activeLook: id }))
    updateScreens()
}

function updateScreens() {
    const lookOutputs = get(looks)[get(activeLook)]?.outputs || null

    let restyled: string[] = []
    outputs.update((a) => {
        restyled = applyLook(a, lookOutputs, get(styles))
        return a
    })
    if (restyled.length) refreshOut(restyled)
}

export function createLook(name: string, copyOf = ""): string {
    const id = uid()
    const look: Look = { name, outputs: clone(get(looks)[copyOf]?.outputs || {}) }
    special.update((a) => ({ ...a, looks: { ...a.looks, [id]: look } }))
    return id
}

export function renameLook(id: string, name: string) {
    const look = get(looks)[id]
    if (!look || !name.trim()) return
    special.update((a) => ({ ...a, looks: { ...a.looks, [id]: { ...look, name: name.trim() } } }))
}

export function deleteLook(id: string) {
    if (get(activeLook) === id) setLook(DEFAULT_LOOK)
    special.update((a) => {
        const newLooks = { ...a.looks }
        delete newLooks[id]
        return { ...a, looks: newLooks }
    })
}

/** a change to the live look is shown on the screens right away */
export function updateLook(id: string, outputId: string, value: LookOutput) {
    const look = get(looks)[id]
    if (!look) return

    const newLook: Look = { ...look, outputs: { ...look.outputs, [outputId]: { ...look.outputs[outputId], ...value } } }
    special.update((a) => ({ ...a, looks: { ...a.looks, [id]: newLook } }))
    if (get(activeLook) === id) updateScreens()
}
