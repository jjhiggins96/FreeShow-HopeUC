// Signs the update zips, so the app can tell they were released by us. Runs in .github/workflows/mac-app.yml.
// Writes "<zip>.sig" next to each zip.
// Usage: UPDATE_SIGNING_KEY=<private key> node scripts/signing/signUpdate.js <version> <zip>...
const { createHash, createPrivateKey, createPublicKey, sign } = require("crypto")
const { readFileSync, writeFileSync } = require("fs")
const { basename, join } = require("path")

const HELPER = join(__dirname, "..", "..", "src", "electron", "utils", "updateSignature.ts")

/** The same text as getSignedText in updateSignature.ts */
function getSignedText(version, name, sha256) {
    return `Hope UC Studio update\n${version}\n${name}\n${sha256}\n`
}

function run() {
    const [version, ...zips] = process.argv.slice(2)
    if (!/^\d+\.\d+\.\d+$/.test(version || "") || !zips.length) throw new Error("Usage: signUpdate.js <version> <zip>...")
    if (!process.env.UPDATE_SIGNING_KEY) throw new Error("UPDATE_SIGNING_KEY is missing. Add it under Settings > Environments > release.")

    const key = createPrivateKey({ key: Buffer.from(process.env.UPDATE_SIGNING_KEY.trim(), "base64"), format: "der", type: "pkcs8" })

    // every installed app would refuse an update signed with another key
    const publicKey = createPublicKey(key).export({ format: "der", type: "spki" }).toString("base64")
    if (!readFileSync(HELPER, "utf8").includes(`"${publicKey}"`)) throw new Error("UPDATE_SIGNING_KEY does not belong to a key in updateSignature.ts")

    for (const zip of zips) {
        const sha256 = createHash("sha256").update(readFileSync(zip)).digest("hex")
        writeFileSync(`${zip}.sig`, sign(null, Buffer.from(getSignedText(version, basename(zip), sha256)), key).toString("base64"))
        console.log(`Signed ${basename(zip)}`)
    }
}

module.exports = { getSignedText }
if (require.main === module) run()
