import { BrowserWindow, type WebContents } from "electron"
import { loadWindowContent } from "../.."
import { OUTPUT, STARTUP } from "../../../types/Channels"
import type { Output } from "../../../types/Output"
import { getOutputPart, getScreenOutputs, getScreenSize } from "../../../types/ScreenLayout"
import { outputOptions } from "../../utils/windowOptions"
import { OutputHelper } from "../OutputHelper"
import { setOutputAlwaysOnTop, useOutputPanel } from "./OutputAlwaysOnTop"
import { OutputCloseButton } from "./OutputCloseButton"
import { OutputVisibility } from "./OutputVisibility"
import { RenderGroups } from "./RenderGroups"

type ScreenData = Output & { id: string }

// A screen can have several outputs (mirrored, grouped or edge blended). The first one is the window of the screen itself,
// and this keeps a window for each of the others. They all load the same page, which is told what part of the picture to show.
export class OutputParts {
    private static screens = new Map<string, ScreenData>()
    private static windows = new Map<string, BrowserWindow[]>()
    private static visible = new Set<string>()

    // the first window already tells the app what it plays, so the others may only ask for what they show
    private static readonly REQUESTS = ["REQUEST_DATA_MAIN", "MAIN_SHOWS_DATA", "MAIN_REQUEST_DYNAMIC_VALUE", "MAIN_REQUEST_VOLUME", "MAIN_SHORTCUT", "TOGGLE_OUTPUTS"]
    static isIgnored(sender: WebContents, channel: string) {
        if (this.REQUESTS.includes(channel)) return false
        return [...this.windows.values()].some((list) => list.some((window) => !window.isDestroyed() && window.webContents === sender))
    }

    /** the windows of every output after the first */
    static getWindows(id: string): BrowserWindow[] {
        return (this.windows.get(id) || []).filter((window) => !window.isDestroyed())
    }

    /** the size of the whole picture, when it's shown on more than one output */
    static getFullSize(id: string) {
        const screen = this.screens.get(id)
        return screen?.arrangement ? getScreenSize(screen) : null
    }

    static update(screen: ScreenData) {
        const { id } = screen
        const main = OutputHelper.getOutput(id)
        if (!main || !screen.bounds) return

        this.screens.set(id, screen)
        if (RenderGroups.isRegistered(id)) RenderGroups.updateConfig(id, screen)

        // capture only screens have no displays
        const count = screen.invisible ? 0 : getScreenOutputs(screen).length - 1
        const current = this.getWindows(id)
        current.splice(count).forEach((window) => window.destroy())
        while (current.length < count) current.push(this.createWindow(screen, current.length + 1))
        this.windows.set(id, current)

        ;[main.window, ...current].forEach((window, i) => this.send(window, id, i))
        this.restoreBounds(id)

        if (this.visible.has(id)) this.show(screen, true)
    }

    static setAlwaysOnTop(id: string, value: boolean) {
        const screen = this.screens.get(id)
        if (screen) this.screens.set(id, { ...screen, alwaysOnTop: value })
        this.getWindows(id).forEach((window) => {
            setOutputAlwaysOnTop(window, value)
            window.setSkipTaskbar(value)
        })
    }

    static remove(id: string) {
        this.getWindows(id).forEach((window) => window.destroy())
        this.windows.delete(id)
        this.screens.delete(id)
        this.visible.delete(id)
    }

    /** returns true if any of them is shown */
    static show(screen: ScreenData, force = false) {
        const { id } = screen
        this.visible.add(id)

        const outputs = getScreenOutputs(screen)
        const appBounds = OutputVisibility.getMainWindowBounds()
        let shown = false
        this.getWindows(id).forEach((window, i) => {
            const output = outputs[i + 1]
            const bounds = output && OutputVisibility.resolveOutputBounds(output)
            const coversApp = !force && !!bounds && OutputVisibility.amountCovered(bounds, appBounds) > 0.5
            if (!output || output.placeholder || coversApp) {
                if (window.isVisible()) OutputVisibility.hideWindow(window)
                return
            }

            if (!window.isVisible()) OutputVisibility.showWindow(window, screen.alwaysOnTop !== false)
            this.setBounds(window, bounds)
            shown = true
        })
        if (shown) OutputCloseButton.raised(id)
        return shown
    }

    static hide(id: string) {
        this.visible.delete(id)
        this.getWindows(id).forEach((window) => OutputVisibility.hideWindow(window))
    }

    /** displays were changed */
    static restoreBounds(id: string) {
        const screen = this.screens.get(id)
        if (!screen) return
        const outputs = getScreenOutputs(screen)
        this.getWindows(id).forEach((window, i) => outputs[i + 1] && this.setBounds(window, OutputVisibility.resolveOutputBounds(outputs[i + 1])))
    }

    /** tell the page what part to show as soon as it can receive it */
    static sendWhenReady(window: BrowserWindow, id: string, index: number) {
        window.webContents.ipc.on(STARTUP, (_event, msg) => {
            if (msg?.channel === "READY") this.send(window, id, index)
        })
    }

    private static send(window: BrowserWindow, id: string, index: number) {
        const screen = this.screens.get(id)
        if (!screen || !window || window.isDestroyed()) return
        window.webContents.send(OUTPUT, { channel: "PART", data: getOutputPart(screen, index) })
    }

    private static setBounds(window: BrowserWindow, bounds: Electron.Rectangle) {
        window.setBounds(bounds)
        // has to be set twice to work the first time (see OutputBounds)
        setTimeout(() => !window.isDestroyed() && window.setBounds(bounds), 10)
    }

    private static createWindow(screen: ScreenData, index: number) {
        const { bounds } = getScreenOutputs(screen)[index]
        const alwaysOnTop = screen.alwaysOnTop !== false
        const options = { ...outputOptions, ...bounds, alwaysOnTop, skipTaskbar: alwaysOnTop, backgroundColor: screen.transparent ? "#00000000" : "#000000" }
        const window = new BrowserWindow({ ...options, ...(useOutputPanel(alwaysOnTop, false) ? { type: "panel" } : {}) })
        window.setSkipTaskbar(alwaysOnTop)
        window.setMovable(false)
        // the first output plays the sound
        window.webContents.setAudioMuted(true)

        loadWindowContent(window, "output")
        this.sendWhenReady(window, screen.id, index)
        window.once("ready-to-show", () => {
            window.setMenu(null)
            window.setTitle(`${screen.name || "Output"} ${index + 1}`)
        })

        return window
    }
}
