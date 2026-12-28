import { execFileSync } from "child_process"
import { createHash, generateKeyPairSync, sign } from "crypto"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import path from "path"
import { describe, expect, it } from "vitest"
import { getSignedText, isSigned } from "./updateSignature"

function createKey() {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519")
    return { publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64"), privateKey, secret: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64") }
}

const ours = createKey()
const other = createKey()
const update = { version: "1.0.10", name: "Hope-UC-Studio-mac-arm64.zip", sha256: "a".repeat(64) }
const signature = sign(null, Buffer.from(getSignedText(update.version, update.name, update.sha256)), ours.privateKey).toString("base64")

describe("isSigned", () => {
    it("accepts an update signed with a known key", () => {
        expect(isSigned(update, signature, [ours.publicKey])).toBe(true)
        expect(isSigned(update, `${signature}\n`, [other.publicKey, ours.publicKey])).toBe(true)
    })

    it("refuses anything else", () => {
        expect(isSigned(update, signature, [other.publicKey])).toBe(false)
        expect(isSigned(update, signature, [])).toBe(false)
        expect(isSigned(update, "", [ours.publicKey])).toBe(false)
        expect(isSigned(update, "<html>not a signature</html>", [ours.publicKey])).toBe(false)
        expect(isSigned({ ...update, sha256: "b".repeat(64) }, signature, [ours.publicKey])).toBe(false)
        // an old update offered as a newer version, or the one for another chip
        expect(isSigned({ ...update, version: "1.0.11" }, signature, [ours.publicKey])).toBe(false)
        expect(isSigned({ ...update, name: "Hope-UC-Studio-mac-x64.zip" }, signature, [ours.publicKey])).toBe(false)
    })
})

describe("signUpdate.js", () => {
    // a copy of the script, next to a list with our test key
    const root = mkdtempSync(path.join(tmpdir(), "sign test "))
    const script = path.join(root, "scripts", "signing", "signUpdate.js")
    const zip = path.join(root, update.name)
    cpSync("scripts/signing", path.dirname(script), { recursive: true })
    mkdirSync(path.join(root, "src", "electron", "utils"), { recursive: true })
    writeFileSync(path.join(root, "src", "electron", "utils", "updateSignature.ts"), `UPDATE_KEYS = ["${ours.publicKey}"]`)
    writeFileSync(zip, "the app")

    const run = (secret: string, version = "1.0.10") => execFileSync(process.execPath, [script, version, zip], { env: { ...process.env, UPDATE_SIGNING_KEY: secret }, stdio: "pipe" })

    it("makes a signature the app accepts", () => {
        run(ours.secret)
        const sha256 = createHash("sha256").update("the app").digest("hex")
        expect(isSigned({ ...update, sha256 }, readFileSync(`${zip}.sig`, "utf8"), [ours.publicKey])).toBe(true)
    })

    it("stops when the key is missing or not known to the app", () => {
        expect(() => run("")).toThrow("UPDATE_SIGNING_KEY is missing")
        expect(() => run(other.secret)).toThrow("does not belong")
    })
})
