import { describe, expect, it } from "vitest"
import type { FileFolder } from "../../../types/Main"
import { getFolderContent, getRows, searchFiles } from "./mediaFolders"

const file = (path: string) => ({ isFolder: false, path, name: path.split("/").pop()!, stats: {} }) as FileFolder
const folder = (path: string, files: string[]) => ({ isFolder: true, path, name: path.split("/").pop()!, files }) as FileFolder
const toData = (items: FileFolder[]) => Object.fromEntries(items.map((a) => [a.path, a]))

const data = toData([
    folder("/bin", ["/bin/Dust.mp4", "/bin/Aurora.mp4", "/bin/Welcome 10.png", "/bin/Welcome 2.png", "/bin/song.mp3", "/bin/.hidden.png", "/bin/Easter", "/bin/Empty"]),
    ...["Dust.mp4", "Aurora.mp4", "Welcome 10.png", "Welcome 2.png", "song.mp3", ".hidden.png"].map((a) => file(`/bin/${a}`)),
    folder("/bin/Easter", ["/bin/Easter/Cross.jpg"]),
    folder("/bin/Empty", []),
    folder("/pictures", ["/pictures/Photos Library.photoslibrary"]),
    folder("/pictures/Photos Library.photoslibrary", ["/pictures/Photos Library.photoslibrary/a.jpg"])
])
const contents = { "/bin": getFolderContent("/bin", data), "/bin/Easter": getFolderContent("/bin/Easter", toData([folder("/bin/Easter", ["/bin/Easter/Cross.jpg"]), file("/bin/Easter/Cross.jpg")])) }
const others = [{ path: "/pictures", name: "Pictures" }]
const names = (open: string[], all: Parameters<typeof getRows>[0] = contents) => getRows(all, "/bin", others, new Set(open)).map((a) => "  ".repeat(a.depth) + (a.type === "folder" ? `[${a.label || a.name}]` : a.type === "file" ? a.file.name : "empty"))

describe("media bin folders", () => {
    it("lists the folders first, with the ready-made clips in their own", () => {
        expect(names([])).toEqual(["[visuals.ready_made_backgrounds]", "[visuals.ready_made_effects]", "[Easter]", "[Pictures]", "Welcome 2.png", "Welcome 10.png"])
        expect(names(["ready_made_effects", "/bin/Easter"])).toEqual(["[visuals.ready_made_backgrounds]", "[visuals.ready_made_effects]", "  Dust.mp4", "[Easter]", "  Cross.jpg", "[Pictures]", "Welcome 2.png", "Welcome 10.png"])
    })

    it("leaves the library of Photos alone", () => {
        expect(names(["/pictures"], { ...contents, "/pictures": getFolderContent("/pictures", data) })).toContain("  empty")
    })

    it("finds files in every folder, once", () => {
        const found = searchFiles({ ...contents, again: contents["/bin"] }, "r")
        expect(found.map((a) => a.type === "file" && a.file.name)).toEqual(["Aurora.mp4", "Cross.jpg"])
    })
})
