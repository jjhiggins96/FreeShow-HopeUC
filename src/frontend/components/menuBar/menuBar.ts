import { get } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import type { MenuBarState } from "../../../types/Main"
import type { SettingsTabs, TopViews } from "../../../types/Tabs"
import { sendMain } from "../../IPC/main"
import { activeEdit, activePage, activePopup, activeProfile, activeShow, activeStage, dictionary, guideActive, os, outputs, outputState, popupData, profiles, resized, shows, special, stageShows } from "../../stores"
import { DEFAULT_WIDTH, newToast, triggerFunction } from "../../utils/common"
import { translateText } from "../../utils/language"
import { getAccess } from "../../utils/profile"
import { getNormalizedKey, shouldOpenReplace } from "../../utils/shortcuts"
import { isTypingTarget } from "../../utils/shortcutsHelper"
import { menuClick } from "../context/menuClick"
import { openDrawer } from "../edit/scripts/edit"
import { keysToID, sortByName } from "../helpers/array"
import { history } from "../helpers/history"
import { DEFAULT_LOOK } from "../helpers/looks"
import { activeLook, looks, setLook } from "../helpers/looksStore"
import { changeStageOutputLayout, toggleOutputs } from "../helpers/output"
import { OutputHelper } from "../helpers/OutputHelper"
import { selectProjectShow } from "../helpers/showActions"
import { serviceMode } from "../main/serviceMode"
import { clearAll } from "../output/clear"
import { togglePreviewMode } from "../output/preview/slidePreview"
import { openSettings } from "../settings/openSettings"
import { toggleThemesMenu } from "../themes/openThemes"
import { findMenuShortcut } from "./menuBarShortcuts"

// The macOS menu bar (see menuTemplate.ts). It can be clicked at any time, so every item is checked here first.

interface MenuBarAction {
    run: (...args: string[]) => void
    /** can be used by volunteers in service mode */
    service?: boolean
    /** can be used while a popup is open */
    popup?: boolean
}

const live = { service: true, popup: true }

const actions: { [id: string]: MenuBarAction } = {
    // app
    settings: { run: (tab) => openSettings((tab as SettingsTabs) || null) },
    update: { run: () => activePopup.set("app_update") },

    // file
    new_event: {
        run: () => {
            if (getAccess("projects").global === "read") return
            activePage.set("show")
            history({ id: "UPDATE", location: { page: "show", id: "project" } })
        }
    },
    new_song: { run: () => newShow("song", true) },
    new_presentation: { run: () => newShow("presentation") },
    new_announcement: { run: () => newShow("info") },
    import: { run: () => menuClick("import_more") },
    export: { run: () => menuClick("export_more") },
    adjust_timing: {
        run: () => {
            if (!get(activeShow) || (get(activeShow)?.type || "show") !== "show") return newToast("menu_bar.open_song_first")
            activePage.set("show")
            activePopup.set("next_timer")
        }
    },
    bible: { run: () => openPage("scripture"), service: true },
    quit: { run: () => menuClick("quit"), ...live },
    save: { run: () => menuClick("save"), ...live },

    // edit
    undo: { run: () => menuClick("undo") },
    redo: { run: () => menuClick("redo") },
    cut: { run: () => menuClick("cut"), popup: true },
    copy: { run: () => menuClick("copy"), ...live },
    paste: { run: () => menuClick("paste"), popup: true },
    duplicate: { run: () => menuClick("duplicate") },
    delete: { run: () => menuClick("delete") },
    select_all: { run: () => menuClick("selectAll"), ...live },
    find: {
        run: () => {
            if (shouldOpenReplace()) return activePopup.set("find_replace")
            if (get(activePage) !== "show" && get(activePage) !== "scripture") activePage.set("show")
            // let the page open first
            setTimeout(() => triggerFunction("drawer_search"), 50)
        },
        service: true
    },
    history: { run: () => menuClick("history") },

    // view
    show: { run: () => openPage("show"), service: true },
    edit: { run: () => openPage("edit") },
    stage: { run: () => openPage("stage") },
    themes: { run: () => toggleThemesMenu(true) },
    preview_first: { run: () => togglePreviewMode() },
    toggle_events: { run: () => toggleLeftPanel() },
    focus_mode: { run: () => menuClick("focus_mode") },
    media_browser: { run: () => openDrawer("media") },

    // screens
    look: { run: (id) => setLook(id), service: true },
    edit_looks: { run: () => openSettings("looks") },
    toggle_audience: { run: () => toggleScreens("audience"), service: true },
    toggle_stage: { run: () => toggleScreens("stage"), service: true },
    stage_layout: { run: (outputId, stageLayoutId) => changeStageOutputLayout({ outputId, stageLayoutId }) },
    edit_layouts: {
        run: () => {
            const firstStage = get(outputs)[getScreens("stage")[0]]?.stageOutput
            if (!get(activeStage).id && firstStage) activeStage.set({ id: firstStage, items: [] })
            openPage("stage")
        }
    },
    configure_screens: {
        run: () => {
            if (get(profiles)[get(activeProfile) || ""]?.access.settings?.display_settings === "none") return
            activePopup.set("screen_configuration")
        }
    },

    // live
    next_slide: { run: () => OutputHelper.advanceOutputs("next"), ...live },
    previous_slide: { run: () => OutputHelper.advanceOutputs("previous"), ...live },
    next_item: { run: () => selectProjectShow("next"), service: true },
    previous_item: { run: () => selectProjectShow("previous"), service: true },
    clear_all: { run: () => clearAll(true), ...live },

    // help
    quick_search: { run: () => menuClick("quick_search") },
    shortcuts: { run: () => menuClick("shortcuts"), service: true },
    quick_start_guide: { run: () => menuClick("quick_start_guide") },
    about: { run: () => menuClick("about"), service: true }
}

function newShow(category: string, lyrics = false) {
    activePage.set("show")
    popupData.set({ category, lyrics })
    activePopup.set("show")
}

function openPage(page: TopViews) {
    if (page === "scripture" && getAccess("scripture").global === "none") return

    if (page === "edit") {
        const editing = get(activeEdit)
        const editingOther = editing.id && (editing.type || "show") !== "show"
        if (!editingOther) {
            const show = get(activeShow)
            if (!show || (show.type || "show") !== "show") return newToast("menu_bar.open_song_first")

            const access = getAccess("shows")
            const { category, locked } = get(shows)[show.id] || {}
            if (locked || access.global === "read" || access[category || ""] === "read") return
            if (editing.showId !== show.id) activeEdit.set({ slide: 0, items: [], showId: show.id })
        }
    }

    activePage.set(page)
}

const CLOSED_PANEL_WIDTH = 4
let leftPanelWidth = 0
function toggleLeftPanel() {
    const width = get(resized).leftPanel
    const isOpen = width > CLOSED_PANEL_WIDTH
    if (isOpen) leftPanelWidth = width
    resized.set({ ...get(resized), leftPanel: isOpen ? CLOSED_PANEL_WIDTH : leftPanelWidth || DEFAULT_WIDTH })
}

// SCREENS

export type ScreenGroup = "audience" | "stage"

/** screens in use, that are shown on a display */
export function getScreens(group: ScreenGroup, list = get(outputs)): string[] {
    return Object.keys(list).filter((id) => list[id].enabled && !list[id].invisible && !!list[id].stageOutput === (group === "stage"))
}

export function areScreensOn(group: ScreenGroup, list = get(outputs), states = get(outputState)): boolean {
    return getScreens(group, list).some((id) => states.find((a) => a.id === id)?.active === true)
}

export function toggleScreens(group: ScreenGroup, state = !areScreensOn(group)) {
    const ids = getScreens(group)
    if (ids.length) toggleOutputs(ids, { state })
}

// CLICK

/** cmd shortcuts are handled by the window first, and then clicked in the menu by macOS */
const SHORTCUT_HANDLED_TIME = 400
let lastShortcut = 0

export function menuBarClick(data: string) {
    if (Date.now() - lastShortcut < SHORTCUT_HANDLED_TIME) return
    runMenuBarAction(data)
}

export function runMenuBarAction(data: string) {
    const [id, ...args] = data.split(":")
    const action = actions[id]
    if (!action) return console.error("Unknown menu item:", id)

    if (get(serviceMode) && !action.service) return newToast("menu_bar.not_in_service_mode")
    if (get(activePopup) && !action.popup) return
    if (get(guideActive) && id !== "quit") return

    action.run(...args)
}

// KEYBOARD

function keydown(e: KeyboardEvent) {
    if (get(os).platform !== "darwin" || !e.metaKey || e.key === "Meta") return

    // keys are handled in order, and the menu item is clicked last
    lastShortcut = Date.now()
    setTimeout(() => (lastShortcut = Date.now()))

    const shortcut = findMenuShortcut(e, getNormalizedKey(e))
    if (!shortcut) return

    // used to move or delete in text
    if (shortcut.notInText && isTypingTarget(document.activeElement)) return

    e.stopImmediatePropagation()
    // hidden by macOS
    if (shortcut.id === "hide") return

    e.preventDefault()
    if (!e.repeat || shortcut.repeat) runMenuBarAction(shortcut.id)
}

// STATE

function getState(): MenuBarState {
    const name = (a: { name?: string }) => a.name || "—"
    return {
        audienceOn: areScreensOn("audience"),
        stageOn: areScreensOn("stage"),
        previewFirst: !!get(special).previewMode,
        stageScreens: sortByName(keysToID(get(outputs)).filter((a) => a.enabled && a.stageOutput)).map((a) => ({ id: a.id, name: name(a), layout: a.stageOutput! })),
        stageLayouts: sortByName(keysToID(get(stageShows))).map((a) => ({ id: a.id, name: name(a) })),
        looks: [{ id: DEFAULT_LOOK, name: translateText("looks.default") }, ...sortByName(keysToID(get(looks))).map((a) => ({ id: a.id, name: name(a) }))],
        activeLook: get(activeLook)
    }
}

let initialized = false
export function initMenuBar() {
    if (initialized) return
    initialized = true

    // before all other shortcuts
    window.addEventListener("keydown", keydown, true)

    // the menu is made again each time it changes
    let previous = ""
    let timeout: NodeJS.Timeout | null = null
    function update() {
        if (timeout) return
        timeout = setTimeout(() => {
            timeout = null
            if (get(os).platform !== "darwin") return

            const state = getState()
            if (JSON.stringify(state) === previous) return
            previous = JSON.stringify(state)
            sendMain(Main.MENU_BAR, state)
        }, 200)
    }

    ;[dictionary, os, outputs, outputState, special, stageShows].forEach((store: any) => store.subscribe(update))
}
