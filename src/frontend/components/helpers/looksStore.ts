import { derived, get } from "svelte/store"
import { uid } from "uid"
import type { Look, LookOutput, Looks } from "../../../types/Looks"
import { outputs, special, styles, templateCategories, templates } from "../../stores"
import { clone } from "./array"
import { applyLook, DEFAULT_LOOK } from "./looks"
import { GET_DEFAULT_STYLE, refreshOut } from "./output"
import { findOrMakeTheme } from "./screenThemes"
import { getScriptureSlide } from "./themeSlides"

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

/** the theme a screen has when the look does not choose one */
export function setOwnTheme(outputId: string, styleId: string) {
    let changed = false
    outputs.update((a) => {
        const output = a[outputId]
        if (!output) return a

        // the live look has another theme on the screen
        if (output.lookStyle && output.lookStyle.applied === output.style) {
            output.lookStyle.base = styleId
            return a
        }

        delete output.lookStyle
        output.style = styleId
        changed = true
        return a
    })
    if (changed) refreshOut([outputId])
}

/** put a slide theme (template) on a screen: returns the id of the screen theme to use */
export function getThemeFromTemplate(templateId: string, currentStyleId: string): string {
    const template = get(templates)[templateId]
    if (!template) return currentStyleId

    const { id, style } = findOrMakeTheme(get(styles), templateId, template, currentStyleId, GET_DEFAULT_STYLE(), get(templateCategories), getScriptureSlide(get(templates), templateId))
    if (!style) return id

    const newId = uid()
    styles.update((a) => ({ ...a, [newId]: style }))
    return newId
}

/** a change to the live look is shown on the screens right away */
export function updateLook(id: string, outputId: string, value: LookOutput) {
    const look = get(looks)[id]
    if (!look) return

    const newLook: Look = { ...look, outputs: { ...look.outputs, [outputId]: { ...look.outputs[outputId], ...value } } }
    special.update((a) => ({ ...a, looks: { ...a.looks, [id]: newLook } }))
    if (get(activeLook) === id) updateScreens()
}
