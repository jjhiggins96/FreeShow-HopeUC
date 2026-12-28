import { beforeEach, describe, expect, it, vi } from "vitest"
import type { MenuBarState } from "../../types/Main"

const platform = vi.hoisted(() => ({ isMac: true, isProd: true, getMainWindow: vi.fn() }))
const sendToMain = vi.hoisted(() => vi.fn())
const native = vi.hoisted(() => ({ focused: {} as object | null, sendActionToFirstResponder: vi.fn() }))

vi.mock("electron", () => ({ app: { name: "Hope UC Studio" }, BrowserWindow: { getFocusedWindow: () => native.focused }, Menu: { sendActionToFirstResponder: native.sendActionToFirstResponder } }))
vi.mock("..", () => platform)
vi.mock("../IPC/main", () => ({ sendToMain }))
vi.mock("../IPC/responsesMain", () => ({ openURL: vi.fn() }))

import { menuShortcuts } from "../../frontend/components/menuBar/menuBarShortcuts"
import { settingsTabs } from "../../types/Tabs"
import { template } from "./menuTemplate"

const state: MenuBarState = {
    audienceOn: true,
    stageOn: false,
    previewFirst: true,
    stageScreens: [{ id: "s1", name: "Band & choir", layout: "l2" }],
    stageLayouts: [
        { id: "l1", name: "Big clock" },
        { id: "l2", name: "Lyrics" }
    ],
    looks: [
        { id: "default", name: "Default" },
        { id: "k1", name: "Sermon" }
    ],
    activeLook: "k1"
}

const labels = (menu: any) => menu.submenu.filter((a: any) => a.type !== "separator").map((a: any) => a.label || a.role)
const getMenu = (name: string, menuState = state) => template({}, menuState).find((a: any) => a.label === name)
const getItem = (menu: string, label: string) => getMenu(menu).submenu.find((a: any) => a.label === label)
const allItems = (items: any[]): any[] => items.flatMap((a) => [a, ...allItems(a.submenu || [])])

describe("macOS menu bar", () => {
    beforeEach(() => {
        platform.isMac = true
        native.focused = {}
        sendToMain.mockClear()
        native.sendActionToFirstResponder.mockClear()
    })

    it("has the menus in order", () => {
        expect(template({}).map((a: any) => a.label)).toEqual(["Hope UC Studio", "File", "Edit", "View", "Screens", "Live", "Window", "Help"])
    })

    it("has the settings pages and the update in the app menu", () => {
        expect(labels(getMenu("Hope UC Studio")).slice(0, 3)).toEqual(["About", "Settings…", "Get the Latest Update…"])

        const pages = getItem("Hope UC Studio", "Settings…").submenu
        expect(pages.map((a: any) => a.label).slice(0, 3)).toEqual(["General", "Screens", "Audio"])
        expect(pages).toHaveLength(settingsTabs.length)
        pages.find((a: any) => a.label === "Storage").click()
        expect(sendToMain).toHaveBeenCalledWith("MENU", "settings:files")

        getItem("Hope UC Studio", "Get the Latest Update…").click()
        expect(sendToMain).toHaveBeenLastCalledWith("MENU", "update")
    })

    it("lists looks and stage layouts under Screens", () => {
        expect(labels(getMenu("Screens"))).toEqual(["Audience", "Disable Audience Screens", "Live: Sermon", "Edit Looks…", "Stage", "Enable Stage Screens", "Band && choir: Lyrics", "Edit Layouts…", "Screen Configuration…"])

        const layouts = getItem("Screens", "Band && choir: Lyrics").submenu
        expect(layouts.map((a: any) => [a.label, a.checked])).toEqual([
            ["Big clock", false],
            ["Lyrics", true]
        ])
        layouts[0].click()
        expect(sendToMain).toHaveBeenLastCalledWith("MENU", "stage_layout:s1:l1")

        getItem("Screens", "Live: Sermon").submenu[0].click()
        expect(sendToMain).toHaveBeenLastCalledWith("MENU", "look:default")
    })

    it("can be made before the app has sent anything", () => {
        const menu = template({}).find((a: any) => a.label === "Screens")
        expect(menu.submenu.find((a: any) => a.label === "Enable Stage Screens").enabled).toBe(false)
    })

    it("is translated", () => {
        expect(template({ menu_bar: { screens: "Skjermer" }, titlebar: { file: "Fil" } } as any).map((a: any) => a.label)).toEqual(["Hope UC Studio", "Fil", "Edit", "View", "Skjermer", "Live", "Window", "Help"])
    })

    it("leaves the keyboard to an open file dialog", () => {
        const byKeyboard = [null, undefined, { triggeredByAccelerator: true }]
        native.focused = null
        getItem("Edit", "Paste").click(...byKeyboard)
        getItem("File", "Save").click(...byKeyboard)
        expect(native.sendActionToFirstResponder).toHaveBeenCalledWith("paste:")
        expect(sendToMain).not.toHaveBeenCalled()

        native.focused = {}
        getItem("Edit", "Paste").click(...byKeyboard)
        expect(sendToMain).toHaveBeenCalledWith("MENU", "paste")
    })

    it("only shows shortcuts that the window knows, and each one once", () => {
        const names: { [key: string]: string } = { Down: "ArrowDown", Up: "ArrowUp" }
        const fromMenu = allItems(template({}, state))
            .filter((a) => a.accelerator)
            .map((a) => a.accelerator as string)
        expect(new Set(fromMenu).size).toBe(fromMenu.length)

        const known = menuShortcuts.map((a) => [a.ctrl && "Ctrl", a.alt && "Alt", a.shift && "Shift", "Cmd", (a.code || a.key)!.replace("Digit", "").toUpperCase()].filter(Boolean).join("+"))
        // handled in shortcuts.ts
        const other = ["Cmd+I", "Cmd+E", "Cmd+S", "Cmd+Z", "Shift+Cmd+Z", "Cmd+X", "Cmd+C", "Cmd+V", "Cmd+D", "Cmd+A", "Cmd+F", "Shift+Cmd+F"]
        const unknown = fromMenu.filter((a) => {
            const parts = a.split("+")
            const key = parts.pop()!
            return !other.includes(a) && !known.includes([...parts, (names[key] || key).toUpperCase()].join("+"))
        })
        expect(unknown).toEqual([])
    })
})

describe("menu bar on other systems", () => {
    it("is simple, as the settings have a button in the window", () => {
        platform.isMac = false
        const menus = template({}, state)
        expect(menus.map((a: any) => a.label)).toEqual(["File", "Edit", "View", "Help"])
        expect(allItems(menus).some((a) => a.accelerator)).toBe(false)
    })
})
