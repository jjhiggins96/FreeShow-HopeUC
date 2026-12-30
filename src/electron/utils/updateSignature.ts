import { createPublicKey, verify } from "crypto"

/**
 * Updates must be signed with the private half of one of these keys, which is only stored in the GitHub environment "release".
 * To replace a key: release a version that lists both the old and the new one, then sign later versions with the new one.
 */
export const UPDATE_KEYS: string[] = ["MCowBQYDK2VwAyEA5xJpgAONviljTQKm248TItTapjKsOq+LsJBYOQRQJrQ="]

/** The version and file name are included, so an older signed update can't be passed off as a new one */
export function getSignedText(version: string, name: string, sha256: string) {
    return `Hope UC Studio update\n${version}\n${name}\n${sha256}\n`
}

export function isSigned(update: { version: string; name: string; sha256: string }, signature: string, keys = UPDATE_KEYS) {
    const text = Buffer.from(getSignedText(update.version, update.name, update.sha256))
    return keys.some((key) => verify(null, text, createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" }), Buffer.from(signature.trim(), "base64")))
}
