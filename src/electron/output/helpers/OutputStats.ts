import { app } from "electron"
import { OUTPUT } from "../../../types/Channels"
import type { OutputStatsData } from "../../../types/Output"
import { OutputHelper } from "../OutputHelper"
import { OutputParts } from "./OutputParts"

const INTERVAL = 1000

// "Show performance statistics on screen": each window counts its own frames, and is told the graphics memory from here
export class OutputStats {
    private static timer: NodeJS.Timeout | null = null

    static setEnabled(enabled: boolean) {
        if (enabled === !!this.timer) return

        if (enabled) {
            this.timer = setInterval(() => this.send(this.getStats()), INTERVAL)
            this.send(this.getStats())
            return
        }

        clearInterval(this.timer!)
        this.timer = null
        this.send(null)
    }

    private static getStats(): OutputStatsData {
        const gpu = app.getAppMetrics().find((a) => a.type === "GPU")
        return { graphicsMemoryMB: gpu ? Math.round(gpu.memory.workingSetSize / 1024) : 0 }
    }

    // only to windows on a display: capture windows are the picture of a network output (e.g. a livestream)
    private static send(data: OutputStatsData | null) {
        OutputHelper.getAllOutputs().forEach(({ id, window, invisible }) => {
            const windows = [...(invisible ? [] : [window]), ...OutputParts.getWindows(id)]
            windows.forEach((a) => a && !a.isDestroyed() && a.webContents.send(OUTPUT, { channel: "STATS", data }))
        })
    }
}
