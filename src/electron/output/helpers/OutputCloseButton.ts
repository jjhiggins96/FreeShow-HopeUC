import { BrowserWindow, screen, type Point, type Rectangle } from "electron"
import { getMainWindow, toApp } from "../.."
import { OUTPUT } from "../../../types/Channels"
import { closeScreenOptions } from "../../utils/windowOptions"
import { OutputHelper } from "../OutputHelper"
import { setOutputAlwaysOnTop, useOutputPanel } from "./OutputAlwaysOnTop"
import { OutputParts } from "./OutputParts"
import { contains, findCloseButton, type ScreenWindow } from "./closeButtonPlacement"

// An X for screens that open on the computer itself, where they cover the app and have no title bar.
// It shows while the mouse moves over such a screen. It's a window of its own, so it's never part of a capture,
// and the mouse is read from the system as macOS doesn't send mouse moves to windows that aren't focused.
export class OutputCloseButton {
    private static readonly CHECK_INTERVAL = 150
    private static readonly VISIBLE_TIME = 2500

    private static button: BrowserWindow | null = null
    private static ready = false
    private static timer: NodeJS.Timeout | null = null
    private static order = new Map<string, number>()
    private static orderCount = 0

    private static activeId = ""
    private static lastCursor: Point | null = null
    private static lastMoved = 0

    /** a screen was shown or moved to the front */
    static raised(id: string) {
        this.order.set(id, ++this.orderCount)
        this.hide() // placed again above the raised window
        if (!this.timer) this.timer = setInterval(() => this.check(), this.CHECK_INTERVAL)
    }

    static destroy() {
        if (this.timer) clearInterval(this.timer)
        this.timer = null
        this.lastCursor = null
        this.activeId = ""
        this.ready = false
        if (this.button && !this.button.isDestroyed()) this.button.destroy()
        this.button = null
    }

    private static check() {
        const windows = this.getVisibleScreens()
        if (!windows.length) return this.destroy()

        const cursor = screen.getCursorScreenPoint()
        if (this.lastCursor && (cursor.x !== this.lastCursor.x || cursor.y !== this.lastCursor.y)) this.lastMoved = Date.now()
        this.lastCursor = cursor

        const target = findCloseButton({ cursor, windows, ...this.getApp() })
        const onButton = !!target && target.id === this.activeId && contains(target.button, cursor)
        if (!target || (!onButton && Date.now() - this.lastMoved > this.VISIBLE_TIME)) return this.hide()

        this.show(target.id, target.button)
    }

    private static getVisibleScreens(): ScreenWindow[] {
        return OutputHelper.getAllOutputs()
            .flatMap((a) => (a.invisible ? [] : [a.window, ...OutputParts.getWindows(a.id)].map((window) => ({ id: a.id, window }))))
            .filter((a) => a.window && !a.window.isDestroyed() && a.window.isVisible())
            .map(({ id, window }) => ({ id, bounds: window.getBounds(), alwaysOnTop: window.isAlwaysOnTop(), focused: window.isFocused(), order: this.order.get(id) || 0 }))
    }

    private static getApp() {
        const app = getMainWindow()
        if (!app || app.isDestroyed()) return { appBounds: null, appDisplay: null }

        const bounds = app.getBounds()
        const display = screen.getDisplayMatching(bounds)
        const isMainDisplay = display.id === screen.getPrimaryDisplay().id
        return { appBounds: app.isVisible() && !app.isMinimized() ? bounds : null, appDisplay: isMainDisplay ? display.bounds : null }
    }

    private static show(id: string, bounds: Rectangle) {
        const button = this.getButton()
        if (!this.ready) return

        const current = button.getBounds()
        if (current.x !== bounds.x || current.y !== bounds.y) button.setBounds(bounds)
        if (this.activeId === id && button.isVisible()) return

        this.activeId = id
        button.showInactive()
        setOutputAlwaysOnTop(button, true, 2) // one above the screens
        button.moveTop()
    }

    private static hide() {
        this.activeId = ""
        if (this.button && !this.button.isDestroyed() && this.button.isVisible()) this.button.hide()
    }

    private static getButton() {
        if (this.button && !this.button.isDestroyed()) return this.button

        const button = new BrowserWindow({ ...closeScreenOptions, ...(useOutputPanel(true, false) ? { type: "panel" } : {}) })
        this.button = button
        this.ready = false
        button.webContents.once("did-finish-load", () => {
            if (this.button === button) this.ready = true
        })
        button.webContents.on("did-navigate-in-page", (_e, url) => {
            if (!url.endsWith("#close")) return
            const id = this.activeId
            // so the next click on the link is a navigation again
            button.webContents.executeJavaScript("history.replaceState(null, '', location.pathname)").catch(() => null)
            if (id) this.closeScreen(id)
        })
        button.loadFile("public/closeScreen.html")

        return button
    }

    private static closeScreen(id: string) {
        this.hide()

        const window = OutputHelper.getOutput(id)?.window
        if (!window || window.isDestroyed()) return

        OutputHelper.Visibility.hideWindow(window)
        OutputParts.hide(id)
        toApp(OUTPUT, { channel: "OUTPUT_STATE", data: [{ id, active: false }] })
        getMainWindow()?.focus()
    }
}
