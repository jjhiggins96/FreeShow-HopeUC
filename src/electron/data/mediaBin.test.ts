import fs from "fs"
import os from "os"
import path from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { addReadyMadeVisuals, addToMediaBin, removeFromMediaBin } from "./mediaBin"

const mocks = vi.hoisted(() => ({ bin: "", trashItem: vi.fn(async () => {}) }))

vi.mock("electron", () => ({ shell: { trashItem: mocks.trashItem } }))
vi.mock("../utils/files", () => ({
    getDataFolderPath: () => mocks.bin,
    getExtension: (name: string) => path.extname(name).substring(1).toLowerCase(),
    sanitizeFileName: (name: string) => name.replace(/[<>:"/\\|?*]/g, "")
}))

let root = ""
beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "media-bin-"))
    mocks.bin = path.join(root, "bin")
    fs.mkdirSync(mocks.bin)
    mocks.trashItem.mockClear()
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

function createFile(name: string, content: string, folder = "source") {
    const filePath = path.join(root, folder, name)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, content)
    return { name, path: filePath }
}
const binFiles = () => fs.readdirSync(mocks.bin).sort()

describe("addToMediaBin", () => {
    it("keeps a copy when the original is deleted", async () => {
        const file = createFile("photo.JPG", "photo")
        const result = await addToMediaBin([file])
        fs.rmSync(file.path)

        expect(result.added).toEqual([path.join(mocks.bin, "photo.JPG")])
        expect(fs.readFileSync(result.added[0], "utf8")).toBe("photo")
    })

    it("does not add the same file twice", async () => {
        const file = createFile("song.mp3", "song")
        await addToMediaBin([file])
        const result = await addToMediaBin([file])

        expect(result.added).toEqual([path.join(mocks.bin, "song.mp3")])
        expect(binFiles()).toEqual(["song.mp3"])
    })

    it("keeps different files with the same name, also when dropped at the same time", async () => {
        const files = ["a", "bb", "ccc"].map((content) => createFile("video.mp4", content, content))
        await Promise.all(files.map((file) => addToMediaBin([file])))

        expect(binFiles()).toEqual(["video 2.mp4", "video 3.mp4", "video.mp4"])
        expect(binFiles().map((name) => fs.readFileSync(path.join(mocks.bin, name), "utf8"))).toEqual(["bb", "ccc", "a"])
    })

    it("sorts out folders, unsupported and missing files, and still adds the rest", async () => {
        const image = createFile("image.png", "image")
        const text = createFile("notes.txt", "text")
        const folder = path.join(root, "source")
        const result = await addToMediaBin([text, { name: "source", path: folder }, { name: "gone.mp4", path: path.join(root, "gone.mp4") }, image])

        expect(result).toEqual({ added: [path.join(mocks.bin, "image.png")], folders: [folder], unsupported: ["notes.txt"], failed: ["gone.mp4"] })
        expect(binFiles()).toEqual(["image.png"])
    })

    it("saves images dragged from a browser, and can't be tricked out of the bin", async () => {
        const data = "data:image/png;base64," + Buffer.from("web").toString("base64")
        const result = await addToMediaBin([{ name: "../../web.png", data }])

        expect(result.added).toEqual([path.join(mocks.bin, "web.png")])
        expect(fs.readFileSync(result.added[0], "utf8")).toBe("web")
    })

    it("leaves a file that is already in the bin alone", async () => {
        const file = createFile("loop.mp4", "loop", "bin")
        expect((await addToMediaBin([file])).added).toEqual([file.path])
        expect(binFiles()).toEqual(["loop.mp4"])
    })
})

describe("removeFromMediaBin", () => {
    it("only moves files inside the bin to the trash", async () => {
        const inside = createFile("a.png", "a", "bin").path
        const outside = createFile("b.png", "b").path
        const sneaky = path.join(mocks.bin, "..", "source", "b.png")
        const result = await removeFromMediaBin([inside, outside, sneaky, mocks.bin])

        expect(result).toEqual({ removed: [inside], failed: [outside, sneaky, mocks.bin] })
        expect(mocks.trashItem.mock.calls).toEqual([[inside]])
    })
})

describe("addReadyMadeVisuals", () => {
    it("copies them once, and keeps other files with the same name", async () => {
        createFile("Aurora.mp4", "ready-made", "app/backgrounds")
        createFile("Dust.mp4", "dust", "app/effects")
        createFile("notes.txt", "-", "app/effects")
        createFile("Aurora.mp4", "a different one", "bin")

        const result = await addReadyMadeVisuals(undefined, path.join(root, "app"))
        expect(result).toEqual({ backgrounds: [path.join(mocks.bin, "Aurora 2.mp4")], effects: [path.join(mocks.bin, "Dust.mp4")], failed: [] })
        expect(fs.readFileSync(path.join(mocks.bin, "Aurora.mp4"), "utf8")).toBe("a different one")

        // again, e.g. after an update
        expect(await addReadyMadeVisuals(undefined, path.join(root, "app"))).toEqual(result)
        expect(fs.readdirSync(mocks.bin).sort()).toEqual(["Aurora 2.mp4", "Aurora.mp4", "Dust.mp4"])
    })

    it("puts back only the missing ones, and tells when the disk is full", async () => {
        ;["Aurora", "Sunrise"].forEach((name) => createFile(`${name}.mp4`, name, "app/backgrounds"))
        createFile("Dust.mp4", "dust", "app/effects")

        expect(await addReadyMadeVisuals(["Sunrise"], path.join(root, "app"))).toEqual({ backgrounds: [path.join(mocks.bin, "Sunrise.mp4")], effects: [], failed: [] })
        expect(fs.readdirSync(mocks.bin)).toEqual(["Sunrise.mp4"])

        const write = vi.spyOn(fs.promises, "writeFile").mockRejectedValueOnce(Object.assign(new Error(), { code: "ENOSPC" }))
        expect(await addReadyMadeVisuals(["Aurora", "Dust"], path.join(root, "app"))).toEqual({ backgrounds: [], effects: [path.join(mocks.bin, "Dust.mp4")], failed: ["Aurora"], isDiskFull: true })
        write.mockRestore()
    })
})
