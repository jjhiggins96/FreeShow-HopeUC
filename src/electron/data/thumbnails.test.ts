import fs from "fs"
import os from "os"
import path from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { doesMediaExist } from "./thumbnails"

vi.mock("electron", () => ({ app: {}, BrowserWindow: class {}, ipcMain: { on: vi.fn(), handle: vi.fn() }, nativeImage: {}, NativeImage: {} }))
vi.mock("..", () => ({ loadWindowContent: vi.fn() }))
vi.mock("../IPC/main", () => ({ requestToMain: vi.fn(), sendToMain: vi.fn() }))
vi.mock("../output/OutputHelper", () => ({ OutputHelper: vi.fn() }))
vi.mock("../utils/helpers", () => ({ waitUntilValueIsDefined: vi.fn() }))
vi.mock("./media", () => ({ imageExtensions: [], videoExtensions: [] }))
vi.mock("./store", () => ({ appDataPath: os.tmpdir() }))
vi.mock("../utils/windowOptions", () => ({ captureOptions: {} }))
vi.mock("../utils/files", () => ({
    createFolder: vi.fn(),
    deleteFile: vi.fn(),
    doesPathExist: () => false,
    doesPathExistAsync: async (filePath: string) => fs.existsSync(filePath),
    getDataFolderPath: () => os.tmpdir(),
    getFileStatsAsync: async (filePath: string) => fs.statSync(filePath),
    makeDir: vi.fn(),
    openInSystem: vi.fn(),
    sanitizeFileName: (name: string) => name
}))

let folder = ""
beforeEach(() => (folder = fs.mkdtempSync(path.join(os.tmpdir(), "thumbnails-"))))
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }))

describe("doesMediaExist", () => {
    it("finds a file that was put back later", async () => {
        const filePath = path.join(folder, "clip.mp4")
        expect(await doesMediaExist({ path: filePath, creationTime: 1000 })).toEqual({ path: filePath, exists: false })

        fs.writeFileSync(filePath, "clip")
        const result = await doesMediaExist({ path: filePath, creationTime: 1000 })
        expect(result.exists).toBe(true)
        expect(result.creationTime).toBeGreaterThan(1000)
    })
})
