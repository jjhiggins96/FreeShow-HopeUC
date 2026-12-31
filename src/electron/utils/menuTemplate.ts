import { app, BrowserWindow, Menu, type KeyboardEvent } from "electron"
import { getMainWindow, isMac, isProd } from ".."
import { ToMain } from "../../types/IPC/ToMain"
import type { MenuBarState } from "../../types/Main"
import type { Dictionary } from "../../types/Settings"
import { settingsTabs, type SettingsTabs } from "../../types/Tabs"
import { sendToMain } from "../IPC/main"
import { openURL } from "../IPC/responsesMain"

// runs the actions in menuBar.ts
const mc = (id: string) => sendToMain(ToMain.MENU, id)

const EMPTY_STATE: MenuBarState = { audienceOn: false, stageOn: false, previewFirst: false, stageScreens: [], stageLayouts: [], looks: [], activeLook: "" }

export function template(strings: Dictionary, state: MenuBarState = EMPTY_STATE): any {
    return isMac ? macTemplate(strings, state) : defaultTemplate(strings)
}

function getHelpItems(strings: Dictionary) {
    return [
        { label: strings.main?.quick_search || "Quick search", click: () => mc("quick_search") },
        { label: strings.popup?.shortcuts || "Shortcuts", click: () => mc("shortcuts") },
        { label: strings.main?.docs || "Docs", click: () => openURL("https://freeshow.app/docs") },
        { label: strings.guide?.start || "Quick start guide", click: () => mc("quick_start_guide") },
        { label: strings.main?.about || "About", click: () => mc("about") },
        { type: "separator" },
        { label: strings.menu_bar?.advanced || "Advanced Settings…", click: () => mc("advanced") }
    ]
}

const devItems = () => (isProd ? [] : [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }])

// MACOS

// The window handles these shortcuts itself (menuBarShortcuts.ts & shortcuts.ts), and ignores the menu click that follows.
// The arrow keys are only named in the label, as they are used for other things while typing.

const separator = { type: "separator" }

function macTemplate(strings: Dictionary, state: MenuBarState) {
    const text = (id: string, fallback: string) => strings.menu_bar?.[id] || fallback
    /** names can have "&", which is used for something else in menus */
    const plain = (name: string) => name.replace(/&/g, "&&")

    function item(id: string, label: string, accelerator = "", options: object = {}) {
        // a file dialog etc. is open
        const click = (_item: any, _window: any, event?: KeyboardEvent) => (event?.triggeredByAccelerator && !BrowserWindow.getFocusedWindow() ? null : mc(id))
        return { label, ...(accelerator ? { accelerator } : {}), click, ...options }
    }

    /** cut, copy etc. also work in the text field of a file dialog */
    function editItem(id: string, label: string, accelerator: string, selector: string) {
        const click = () => (BrowserWindow.getFocusedWindow() ? mc(id) : Menu.sendActionToFirstResponder(selector))
        return { label, accelerator, click }
    }

    // opened with Cmd + , as well (a menu item with a submenu can't have a shortcut)
    const pageNames: { [key in SettingsTabs]?: string } = { display_settings: "Screens", files: "Storage" }
    const settingsPages = settingsTabs.map((id) => item(`settings:${id}`, strings.settings?.[id] || pageNames[id] || id.charAt(0).toUpperCase() + id.slice(1)))

    const appMenu = {
        label: app.name,
        submenu: [{ label: strings.main?.about || "About", role: "about" }, separator, { label: `${strings.menu?.settings || "Settings"}…`, submenu: settingsPages }, item("update", text("update", "Get the Latest Update…")), separator, { role: "services" }, separator, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, separator, { label: strings.main?.quit || "Quit", role: "quit" }]
    }

    const fileMenu = {
        label: strings.titlebar?.file || "File",
        submenu: [
            item("new_event", text("new_event", "New Event"), "Alt+Cmd+N"),
            item("new_song", text("new_song", "New Song from Lyrics…"), "Shift+Cmd+N"),
            item("new_presentation", text("new_presentation", "New Presentation…")),
            item("new_announcement", text("new_announcement", "New Announcement…")),
            separator,
            item("import", text("import", "Import…"), "Cmd+I"),
            item("export", text("export", "Export…"), "Cmd+E"),
            separator,
            item("adjust_timing", text("adjust_timing", "Adjust Timing…"), "Alt+Cmd+T"),
            item("bible", text("bible", "Bible…"), "Shift+Cmd+B"),
            separator,
            // no shortcut, as closing the window quits the app
            item("quit", text("close_window", "Close Window")),
            separator,
            item("save", strings.actions?.save || "Save", "Cmd+S")
        ]
    }

    const editMenu = {
        label: strings.titlebar?.edit || "Edit",
        submenu: [
            editItem("undo", strings.actions?.undo || "Undo", "Cmd+Z", "undo:"),
            editItem("redo", strings.actions?.redo || "Redo", "Shift+Cmd+Z", "redo:"),
            separator,
            editItem("cut", strings.actions?.cut || "Cut", "Cmd+X", "cut:"),
            editItem("copy", strings.actions?.copy || "Copy", "Cmd+C", "copy:"),
            editItem("paste", strings.actions?.paste || "Paste", "Cmd+V", "paste:"),
            { label: text("paste_match_style", "Paste and Match Style"), click: () => getMainWindow()?.webContents.pasteAndMatchStyle() },
            item("duplicate", strings.actions?.duplicate || "Duplicate", "Cmd+D"),
            item("delete", strings.actions?.delete || "Delete"),
            editItem("select_all", strings.actions?.selectAll || "Select All", "Cmd+A", "selectAll:"),
            separator,
            item("find", text("find", "Find in Library"), "Cmd+F"),
            separator,
            item("history", strings.popup?.history || "History")
        ]
    }

    const viewMenu = {
        label: strings.titlebar?.view || "View",
        submenu: [
            ...devItems(),
            item("show", text("show", "Show"), "Ctrl+Cmd+1"),
            item("edit", text("edit", "Edit"), "Ctrl+Cmd+2"),
            item("stage", text("stage", "Stage"), "Ctrl+Cmd+3"),
            item("settings", text("settings", "Settings"), "Ctrl+Cmd+4"),
            item("themes", text("themes", "Themes"), "Ctrl+Cmd+5"),
            item("visuals", text("visuals", "Visuals"), "Ctrl+Cmd+6"),
            separator,
            item("preview_first", text("preview_first", "Preview First"), "Alt+Cmd+P", { type: "checkbox", checked: state.previewFirst }),
            separator,
            item("toggle_events", text("toggle_events", "Show or Hide Events"), "Alt+Cmd+0"),
            item("focus_mode", text("focus_mode", "Service Order"), "Shift+Cmd+F"),
            item("media_browser", text("media_browser", "Media Browser"), "Alt+Cmd+2")
        ]
    }

    const layoutName = (id: string) => state.stageLayouts.find((a) => a.id === id)?.name || "—"
    const stageItems = state.stageScreens.map((screen) => ({
        label: plain(`${screen.name}: ${layoutName(screen.layout)}`),
        submenu: state.stageLayouts.map((layout) => item(`stage_layout:${screen.id}:${layout.id}`, plain(layout.name), "", { type: "checkbox", checked: layout.id === screen.layout }))
    }))

    const activeLook = state.looks.find((a) => a.id === state.activeLook)
    const lookItems = !activeLook ? [] : [{ label: plain(`${text("live_look", "Live")}: ${activeLook.name}`), submenu: state.looks.map((look) => item(`look:${look.id}`, plain(look.name), "", { type: "checkbox", checked: look.id === activeLook.id })) }]

    const screensMenu = {
        label: text("screens", "Screens"),
        submenu: [
            { label: text("audience", "Audience"), enabled: false },
            state.audienceOn ? item("toggle_audience", text("disable_audience", "Disable Audience Screens"), "Cmd+1") : item("toggle_audience", text("enable_audience", "Enable Audience Screens"), "Cmd+1"),
            ...lookItems,
            item("edit_looks", text("edit_looks", "Edit Looks…")),
            separator,
            { label: text("stage", "Stage"), enabled: false },
            { ...(state.stageOn ? item("toggle_stage", text("disable_stage", "Disable Stage Screens"), "Cmd+2") : item("toggle_stage", text("enable_stage", "Enable Stage Screens"), "Cmd+2")), enabled: !!stageItems.length },
            ...stageItems,
            item("edit_layouts", text("edit_layouts", "Edit Layouts…"), "Cmd+4"),
            separator,
            item("configure_screens", text("configure_screens", "Screen Configuration…"), "Alt+Cmd+1")
        ]
    }

    const liveMenu = {
        label: text("live", "Live"),
        submenu: [item("next_slide", text("next_slide", "Next Slide (Right Arrow)")), item("previous_slide", text("previous_slide", "Previous Slide (Left Arrow)")), separator, item("next_item", text("next_item", "Next Item"), "Cmd+Down"), item("previous_item", text("previous_item", "Previous Item"), "Cmd+Up"), separator, item("clear_all", text("clear_all", "Clear All"), "Shift+Cmd+Backspace")]
    }

    // the minimize & close roles would add Cmd + M (mute) & Cmd + W (quits the app)
    const windowMenu = {
        label: text("window", "Window"),
        submenu: [{ label: text("minimize", "Minimize"), click: () => getMainWindow()?.minimize() }, { label: text("zoom", "Zoom"), role: "zoom" }, separator, { label: app.name, click: () => showMainWindow() }, item("configure_screens", text("configure_screens", "Screen Configuration…")), separator, { label: text("bring_all_to_front", "Bring All to Front"), role: "front" }]
    }

    const helpMenu = { label: strings.titlebar?.help || "Help", role: "help", submenu: getHelpItems(strings) }

    return [appMenu, fileMenu, editMenu, viewMenu, screensMenu, liveMenu, windowMenu, helpMenu]
}

function showMainWindow() {
    const window = getMainWindow()
    if (window?.isMinimized()) window.restore()
    window?.show()
}

// OTHER SYSTEMS

function defaultTemplate(strings: Dictionary) {
    const fileMenu = {
        label: strings.titlebar?.file || "File",
        submenu: [
            { label: strings.actions?.save || "Save", click: () => mc("save") }, // , accelerator: "CmdOrCtrl+S"
            { label: strings.actions?.import || "Import", click: () => mc("import") },
            { label: strings.actions?.export || "Export", click: () => mc("export") },
            { type: "separator" },
            { label: strings.main?.quit || "Quit", click: () => mc("quit") }
        ]
    }

    const editMenu = {
        label: strings.titlebar?.edit || "Edit",
        submenu: [
            { label: strings.actions?.undo || "Undo", click: () => mc("undo") }, // , accelerator: "CmdOrCtrl+Z"
            { label: strings.actions?.redo || "Redo", click: () => mc("redo") }, // , accelerator: "CmdOrCtrl+Y"
            { label: strings.popup?.history || "History", click: () => mc("history") },
            { type: "separator" },
            { label: strings.actions?.cut || "Cut", click: () => mc("cut") },
            { label: strings.actions?.copy || "Copy", click: () => mc("copy") }, // , accelerator: "CmdOrCtrl+C"
            { label: strings.actions?.paste || "Paste", click: () => mc("paste") }, // , accelerator: "CmdOrCtrl+V"
            { label: strings.actions?.delete || "Delete", click: () => mc("delete") },
            { type: "separator" },
            { label: strings.actions?.selectAll || "Select All", click: () => mc("select_all") } //   , accelerator: "CmdOrCtrl+A"
        ]
    }

    const viewMenu = {
        label: strings.titlebar?.view || "View",
        submenu: [
            ...devItems(),
            { label: strings.actions?.focus_mode || "Toggle Focus mode", click: () => mc("focus_mode") }, // , accelerator: "CmdOrCtrl+Shift+F"
            { label: strings.actions?.fullscreen || "Toggle Fullscreen", role: "togglefullscreen" }
        ]
    }

    const helpMenu = { label: strings.titlebar?.help || "Help", submenu: getHelpItems(strings) }

    // as Array<(Electron.MenuItemConstructorOptions) | (Electron.MenuItem)>
    return [fileMenu, editMenu, viewMenu, helpMenu]
}
