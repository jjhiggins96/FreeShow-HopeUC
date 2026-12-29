import path from "path"

export interface Release {
    tag_name: string
    assets: { name: string; browser_download_url: string; digest?: string | null }[]
}

export interface Update {
    version: string
    name: string
    url: string
    sha256: string
    /** missing when the release was not signed */
    signatureUrl?: string
}

function parseVersion(version: string) {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(version)
    if (!match) throw new Error(`Unknown version: ${version}`)

    // a test build ("1.0.4-test.31") comes before the release with the same number
    return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] ? 0 : 1]
}

export function isNewer(version: string, thanVersion: string) {
    const a = parseVersion(version)
    const b = parseVersion(thanVersion)
    const different = a.findIndex((value, i) => value !== b[i])
    return different !== -1 && a[different] > b[different]
}

/** The release to install, or null when this app is already up to date */
export function pickUpdate(release: Release, currentVersion: string, arch: string): Update | null {
    if (!isNewer(release.tag_name, currentVersion)) return null

    const asset = release.assets.find((a) => a.name.endsWith(`-mac-${arch}.zip`))
    if (!asset) throw new Error(`Release ${release.tag_name} has no download for ${arch}`)

    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset.digest || "")?.[1]
    if (!sha256) throw new Error(`Release ${release.tag_name} has no checksum`)

    const signatureUrl = release.assets.find((a) => a.name === `${asset.name}.sig`)?.browser_download_url

    return { version: release.tag_name.replace(/^v/, ""), name: asset.name, url: asset.browser_download_url, sha256, signatureUrl }
}

/** /Applications/Name.app/Contents/MacOS/Name -> /Applications/Name.app */
export function getMacBundlePath(execPath: string) {
    const bundle = path.posix.resolve(execPath, "../../..")
    // macOS runs a quarantined app from a hidden read-only copy until it has been moved
    if (!bundle.endsWith(".app") || bundle.includes("/AppTranslocation/")) return null
    return bundle
}

// arguments: process id, current app, new app, work folder, folder to keep the replaced app in
// The replaced app is kept, so "Switch back" works without internet. The new app can come from that same folder.
// If the swap fails, the old app is put back, and the new one is shown in Finder to move by hand.
export const MAC_SWAP_SCRIPT = `
tries=0
while kill -0 "$1" 2>/dev/null; do
    tries=$((tries + 1))
    [ "$tries" -gt 240 ] && exit 1
    sleep 0.5
done
if mv "$2" "$4/old.app"; then
    if mv "$3" "$2"; then
        open "$2"
        rm -rf "$5"
        mkdir -p "$5" && mv "$4/old.app" "$5/$(basename "$2")"
        rm -rf "$4"
        exit 0
    fi
    rm -rf "$2"
    mv "$4/old.app" "$2"
fi
open "$2"
open -R "$3"
exit 1
`
