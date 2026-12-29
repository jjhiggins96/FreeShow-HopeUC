// Creates the key that signs updates. Only run this once, or to replace the key.
// The private half goes to the clipboard, never on screen. The public half is printed, and is safe to share.
// Usage, on a Mac: node scripts/signing/createKey.js
const { execFileSync } = require("child_process")
const { generateKeyPairSync } = require("crypto")

const { publicKey, privateKey } = generateKeyPairSync("ed25519")
const toText = (key, type) => key.export({ format: "der", type }).toString("base64")

execFileSync("pbcopy", { input: toText(privateKey, "pkcs8") })

console.log(`
The PRIVATE key is now on your clipboard. Don't send it to anyone, Claude included.

PUBLIC key, safe to share:

${toText(publicKey, "spki")}
`)
