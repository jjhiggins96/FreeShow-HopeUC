import { app, ipcMain, powerSaveBlocker } from "electron"
import { mainWindow, powerSaveBlockerId, resetMainWindow } from ".."
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import { sendMain, sendToMain } from "../IPC/main"
import { StreamReceiverHost } from "../capture/StreamReceiverHost"
import { NdiReceiver } from "../ndi/NdiReceiver"
import { OutputHelper } from "../output/OutputHelper"
import { RtmpStreamer } from "../streaming/RtmpStreamer"
import { stopApiListener } from "./api"
import { stopMidi } from "./midi"
import { SpeechToText } from "../ai/stt/SpeechToTextManager"
import { unsetPlayingAudio } from "../audio/nowPlaying"

export let dialogClose = false // is unsaved
export function callClose(e: Electron.Event) {
    if (dialogClose) return
    e.preventDefault()

    // the question has to be seen, also when quitting from the Dock
    if (mainWindow?.isMinimized()) mainWindow.restore()
    mainWindow?.show()

    sendMain(Main.CLOSE, false)
}

/** Quitting closes every window at once, so without this the screens would be gone before the question is answered */
export function callQuit(e: Electron.Event) {
    if (isExiting || !mainWindow || mainWindow.isDestroyed()) return
    callClose(e)
}

let beforeClose: (() => Promise<boolean>) | null = null
/** "before" runs after everything is saved, while the screens are still on. The app stays open if it returns false. */
export function saveAndClose(before: (() => Promise<boolean>) | null = null) {
    beforeClose = before
    sendMain(Main.CLOSE, true)
}

let isExiting = false
export async function exitApp() {
    if (isExiting) return
    isExiting = true

    console.info("Closing app!")

    dialogClose = false

    SpeechToText.stop()

    RtmpStreamer.stopAll()
    await OutputHelper.Lifecycle.closeAllOutputs()
    NdiReceiver.stopReceiversNDI()
    StreamReceiverHost.stop()

    unsetPlayingAudio()

    require("../servers").closeServers()
    stopApiListener()

    stopMidi()

    // relaunch does not work very well as it launched new processes
    // if (!isProd) {
    //     console.log("Dev mode active - Relaunching...")
    //     app.relaunch()
    // } else {
    // this has to be called to actually remove the process!
    // https://stackoverflow.com/a/43520274
    mainWindow?.removeAllListeners("close")
    ipcMain.removeAllListeners()
    // }

    resetMainWindow()

    if (powerSaveBlockerId !== null) {
        powerSaveBlocker.stop(powerSaveBlockerId)
    }

    try {
        app.quit()

        // shouldn't need to use exit!
        setTimeout(() => {
            app.exit()
        }, 1200)
    } catch (err) {
        console.error("Failed closing app:", err)
        isExiting = false
    }
}

export async function closeMain() {
    if (beforeClose) {
        const before = beforeClose
        beforeClose = null

        const shouldClose = await before().catch((err) => {
            console.error("Could not get ready to close:", err)
            return false
        })
        if (!shouldClose) return sendToMain(ToMain.ALERT, "app_update.error_copy")
    }

    dialogClose = true
    mainWindow?.close()
}

// not in use currently - was used when custom data location changed previously
export function forceCloseApp() {
    sendToMain(ToMain.ALERT, "actions.closing")
    // let user read message and action finish
    setTimeout(exitApp, 2000)
}
