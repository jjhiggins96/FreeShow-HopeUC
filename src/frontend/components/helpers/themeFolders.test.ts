import { describe, expect, it } from "vitest"
import { canMoveFolder, getFolderAccess, getFolderPath, getFolderTree, isShownInFolder } from "./themeFolders"

const folders: any = {
    song: { name: "Songs" },
    christmas: { name: "Christmas", parent: "song" },
    carols: { name: "Carols", parent: "christmas" },
    scripture: { name: "Scripture" },
    lost: { name: "Lost", parent: "deleted" }
}

describe("theme folders", () => {
    it("shows what is in the folders inside a folder", () => {
        expect(getFolderPath(folders, "carols")).toEqual(["song", "christmas", "carols"])
        expect(isShownInFolder(folders, "carols", "song")).toBe(true)
        expect(isShownInFolder(folders, "song", "carols")).toBe(false)
        expect(isShownInFolder(folders, null, "all")).toBe(true)
        expect(isShownInFolder(folders, "deleted", "unlabeled")).toBe(true)
        expect(isShownInFolder({ ...folders, song: { name: "Songs", isArchive: true } }, "carols", "all")).toBe(false)
    })

    it("lists each folder under the one it's in", () => {
        const list = Object.keys(folders).map((id) => ({ id }))
        expect(getFolderTree(folders, list).map((a) => `${a.depth} ${a.id}`)).toEqual(["0 song", "1 christmas", "2 carols", "0 scripture", "0 lost"])
        // no access to the one in between
        expect(getFolderTree(folders, [{ id: "song" }, { id: "carols" }]).map((a) => a.depth)).toEqual([0, 0])
    })

    it("can't be moved into itself", () => {
        expect(canMoveFolder(folders, "carols", "scripture")).toBe(true)
        expect(canMoveFolder(folders, "carols", "")).toBe(true)
        expect(canMoveFolder(folders, "song", "carols")).toBe(false)
        expect(canMoveFolder(folders, "song", "song")).toBe(false)
        expect(canMoveFolder(folders, "song", "")).toBe(false)
    })

    it("never loses folders that are inside each other", () => {
        const loop: any = { a: { name: "A", parent: "b" }, b: { name: "B", parent: "a" }, c: { name: "C", parent: "a" } }
        expect(
            getFolderTree(
                loop,
                Object.keys(loop).map((id) => ({ id }))
            )
                .map((a) => a.id)
                .sort()
        ).toEqual(["a", "b", "c"])
    })

    it("has the access of the folder it's in", () => {
        expect(getFolderAccess({ song: "none" }, folders, "carols")).toBe("none")
        expect(getFolderAccess({ song: "read", carols: "write" }, folders, "carols")).toBe("read")
        expect(getFolderAccess({ carols: "none" }, folders, "song")).toBe("write")
    })
})
