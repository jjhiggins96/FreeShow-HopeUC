import { derived, get, writable } from "svelte/store"
import { uid } from "uid"
import type { Styles } from "../../../types/Settings"
import type { Template } from "../../../types/Show"
import { activeEdit, activePage, activeProfile, activeRename, activeStyle, drawerTabsData, focusMode, outputs, profiles, settingsWindow, styles, templateCategories, templates } from "../../stores"
import { translateText } from "../../utils/language"
import { waitForPopupData } from "../../utils/popup"
import { getAccess } from "../../utils/profile"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { setDrawerTabData } from "../helpers/historyHelpers"
import { GET_DEFAULT_STYLE } from "../helpers/output"
import { serviceMode } from "../main/serviceMode"

// The Themes page has both "styles" (screen themes) & "templates" (slide themes).
// They are still stored separately, so everything made before the page was added works as it did.

/** the settings of a screen theme (activeStyle) are open, instead of the list of themes */
export const editingScreenTheme = writable(false)

/** access to the screen themes is set with the other settings pages */
export const screenThemesHidden = derived([profiles, activeProfile], ([$profiles, $activeProfile]) => $profiles[$activeProfile || ""]?.access.settings?.styles === "none")

/** the menu in the top bar */
export const themesMenuOpen = writable(false)

export function toggleThemesMenu(open = !get(themesMenuOpen)) {
    if (canOpenThemes() && !get(focusMode)) themesMenuOpen.set(open)
}

export const canOpenThemes = () => !get(serviceMode) && !(get(screenThemesHidden) && getAccess("templates").global === "none")

/** open the list of themes, or one category of slide themes */
export function openThemes(category = "all") {
    if (!canOpenThemes()) return

    setDrawerTabData("templates", category)
    editingScreenTheme.set(false)
    settingsWindow.set(null)
    activePage.set("themes")
}

export function openScreenTheme(id: string) {
    if (!canOpenThemes() || get(screenThemesHidden)) return

    activeStyle.set(id)
    // nothing to edit, but it can be created from the list
    editingScreenTheme.set(!!get(styles)[id])
    // the settings window would cover it
    settingsWindow.set(null)
    activePage.set("themes")
}

const createStyle = (id: string, style: Styles) => history({ id: "UPDATE", newData: { data: style }, oldData: { id }, location: { page: "settings", id: "settings_style" } })

export async function createScreenTheme(skipPopup = false) {
    const type = skipPopup ? "normal" : await waitForPopupData("choose_style")
    if (!type) return

    // screens without a theme use the default values
    if (!Object.keys(get(styles)).length) createStyle("default", GET_DEFAULT_STYLE())

    let style: Styles = { ...GET_DEFAULT_STYLE(), name: getNewName(translateText("theming.screen_theme"), get(styles)) }
    if (type === "live") {
        style = {
            ...style,
            name: translateText("tabs.live"),
            background: "#01FF70",
            transition: { text: { duration: 500, easing: "sine", type: "fade", between: { type: "none", duration: 500, easing: "sine" } } },
            fit: "blur",
            layers: ["slide", "overlays"],
            lines: 2,
            template: "lowerThird",
            templateScripture: "scriptureLT",
            templateScripture_2: "scriptureLT_2"
        }
    }

    const id = uid()
    createStyle(id, style)
    openScreenTheme(id)
}

/** a new slide theme starts as a copy of the default one, and opens in the editor */
export function createSlideTheme() {
    if (getAccess("templates").global === "read") return

    const { items = [], settings = {} } = clone(get(templates).default || {}) as Partial<Template>
    const category = get(drawerTabsData).templates?.activeSubTab || ""
    const theme = { name: getNewName(translateText("theming.new_name"), get(templates)), color: null, category: get(activePage) === "themes" && get(templateCategories)[category] ? category : null, items, settings }

    const id = uid()
    history({ id: "UPDATE", newData: { data: theme }, oldData: { id }, location: { page: "drawer", id: "template" } })
    // it has a name, and the name field is not visible in the editor
    activeRename.set(null)

    themesMenuOpen.set(false)
    activeEdit.set({ type: "template", id, items: [] })
    activePage.set("edit")
}

function getNewName(name: string, list: { [id: string]: { name: string } }) {
    const names = Object.values(list).map((a) => a.name)
    let number = 1
    while (names.includes(`${name} ${number}`)) number++
    return `${name} ${number}`
}

/** names of the screens that have the theme */
export function getScreensWithTheme(styleId: string, list = get(outputs)) {
    return Object.values(list)
        .filter((a) => a.enabled && !a.stageOutput && a.style === styleId)
        .map((a) => a.name)
}

/** updates one value of a screen theme */
export function updateScreenTheme(id: string, key: string, value: any) {
    if (!get(styles)[id]) return
    history({ id: "UPDATE", newData: { key, data: clone(value) }, oldData: { id }, location: { page: "settings", id: "settings_style", override: "style_" + key } })
}
