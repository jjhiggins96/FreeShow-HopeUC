import { execFileSync } from "child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { describe, expect, it } from "vitest"
import { getMacBundlePath, isNewer, MAC_SWAP_SCRIPT, pickUpdate } from "./updaterHelper"

const digest = "sha256:" + "a".repeat(64)
const release = (patch: number) => ({
    tag_name: `v1.0.${patch}`,
    assets: [
        { name: "Hope-UC-Studio-mac-arm64.dmg", browser_download_url: "dmg", digest },
        { name: "Hope-UC-Studio-mac-arm64.zip.sig", browser_download_url: "arm signature", digest },
        { name: "Hope-UC-Studio-mac-arm64.zip", browser_download_url: "arm", digest },
        { name: "Hope-UC-Studio-mac-x64.zip", browser_download_url: "intel", digest: null }
    ]
})

describe("updaterHelper", () => {
    it("compares versions as numbers", () => {
        expect(isNewer("v1.0.10", "1.0.9")).toBe(true)
        expect(isNewer("1.1.0", "1.0.9")).toBe(true)
        expect(isNewer("1.0.9", "1.0.9")).toBe(false)
        expect(isNewer("1.0.9", "1.1.0")).toBe(false)
        expect(isNewer("1.0.0", "1.0.0-test.4")).toBe(true)
        expect(isNewer("1.0.0-test.4", "1.0.0")).toBe(false)
        expect(() => isNewer("latest", "1.0.0")).toThrow("Unknown version")
    })

    it("only offers a newer release", () => {
        expect(pickUpdate(release(10), "1.0.9", "arm64")).toEqual({ version: "1.0.10", name: "Hope-UC-Studio-mac-arm64.zip", url: "arm", sha256: "a".repeat(64), signatureUrl: "arm signature" })
        expect(pickUpdate(release(9), "1.0.9", "arm64")).toBeNull()
        expect(pickUpdate(release(9), "1.0.10", "arm64")).toBeNull()
    })

    it("refuses a release without a checksum or a matching download", () => {
        expect(() => pickUpdate(release(10), "1.0.9", "x64")).toThrow("checksum")
        expect(() => pickUpdate(release(10), "1.0.9", "ia32")).toThrow("no download")
    })

    it("finds the app bundle", () => {
        expect(getMacBundlePath("/Applications/Hope UC Studio.app/Contents/MacOS/Hope UC Studio")).toBe("/Applications/Hope UC Studio.app")
        expect(getMacBundlePath("/private/var/folders/x/AppTranslocation/1/d/Hope UC Studio.app/Contents/MacOS/Hope UC Studio")).toBeNull()
        expect(getMacBundlePath("/usr/local/bin/electron")).toBeNull()
    })
})

describe.skipIf(process.platform === "win32")("MAC_SWAP_SCRIPT", () => {
    function setup() {
        const root = mkdtempSync(path.join(tmpdir(), "swap test "))
        const paths = { current: path.join(root, "Apps", "My App.app"), work: path.join(root, "update"), previous: path.join(root, "previous-version"), next: path.join(root, "update", "new", "My App.app"), opened: path.join(root, "opened") }
        for (const [folder, text] of [
            [paths.current, "old"],
            [paths.next, "new"]
        ]) {
            mkdirSync(folder, { recursive: true })
            writeFileSync(path.join(folder, "version"), text)
        }

        // stand-in for the macOS "open" command
        const bin = path.join(root, "bin")
        mkdirSync(bin)
        writeFileSync(path.join(bin, "open"), `#!/bin/sh\necho "$@" >> "${paths.opened}"\n`)
        chmodSync(path.join(bin, "open"), 0o755)

        const swap = (next = paths.next) => execFileSync("/bin/sh", ["-c", MAC_SWAP_SCRIPT, "update", "99999999", paths.current, next, paths.work, paths.previous], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, stdio: "pipe" })
        return { ...paths, swap }
    }
    const version = (app: string) => readFileSync(path.join(app, "version"), "utf8")

    it("replaces the app, reopens it and cleans up", () => {
        const { swap, current, work, opened } = setup()
        swap()
        expect(version(current)).toBe("new")
        expect(existsSync(work)).toBe(false)
        expect(readFileSync(opened, "utf8").trim()).toBe(current)
    })

    it("keeps the replaced app, and can switch back and forth", () => {
        const { swap, current, work, previous } = setup()
        const kept = path.join(previous, "My App.app")
        swap()
        expect(version(kept)).toBe("old")

        for (const [now, before] of [
            ["old", "new"],
            ["new", "old"]
        ]) {
            mkdirSync(work, { recursive: true })
            swap(kept)
            expect(version(current)).toBe(now)
            expect(version(kept)).toBe(before)
            expect(readdirSync(previous)).toEqual(["My App.app"])
        }
    })

    it("keeps the old app when the new one is missing", () => {
        const { swap, current, next, opened } = setup()
        execFileSync("rm", ["-rf", next])
        expect(() => swap()).toThrow()
        expect(version(current)).toBe("old")
        expect(readFileSync(opened, "utf8")).toContain(current)
    })
})
