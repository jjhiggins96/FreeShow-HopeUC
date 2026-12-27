import { app, session, shell, type WebContents } from "electron"

// Websites can be shown on slides, and imported files can contain links.
// None of them should reach further than their own page.

export function initWebContentSecurity() {
    // Electron allows everything unless there is a handler
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => callback(isAllowed(contents, permission)))
    session.defaultSession.setPermissionCheckHandler((contents, permission) => isAllowed(contents, permission))

    app.on("web-contents-created", (_e, contents) => {
        contents.on("will-attach-webview", (_event, webPreferences) => {
            // remove unused preload scripts
            delete webPreferences.preload
            webPreferences.nodeIntegration = false
            webPreferences.contextIsolation = true
            webPreferences.sandbox = true
        })

        // the app's own windows can read and change files, so another page must never open inside them
        contents.on("will-navigate", (event) => {
            if (!isAppUrl(contents.getURL()) || isSamePage(contents.getURL(), event.url)) return
            event.preventDefault()
            openInBrowser(event.url)
        })

        contents.setWindowOpenHandler(({ url }) => {
            if (isAppWindow(contents)) openInBrowser(url)
            return { action: "deny" }
        })
    })
}

const WEBSITE_PERMISSIONS = ["fullscreen"]
// this also allows what the app embeds itself, such as captions, which need the microphone
function isAllowed(contents: WebContents | null, permission: string) {
    return WEBSITE_PERMISSIONS.includes(permission) || (!!contents && isAppWindow(contents))
}

function isAppWindow(contents: WebContents) {
    return contents.getType() !== "webview" && isAppUrl(contents.getURL())
}

// data: is the hidden streaming window (WebRtcHost.ts), localhost:3000 is development
export function isAppUrl(url: string) {
    return url.startsWith("file://") || url.startsWith("data:text/html") || url.startsWith("http://localhost:3000/")
}

export function isSamePage(currentUrl: string, newUrl: string) {
    return currentUrl.split(/[?#]/)[0] === newUrl.split(/[?#]/)[0]
}

function openInBrowser(url: string) {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
}
