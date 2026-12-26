const { execFileSync } = require("child_process")
const { join } = require("path")

// macOS remembers "allow access to Documents" and similar answers by the app's "designated requirement".
// Without a certificate that defaults to a hash of this exact build, so every update looked like a new app
// and all the questions came back. Naming the app by its id instead makes each build count as the same app.
//
// This is weaker than a real certificate: another program on the Mac could use the same id.
// If the app ever gets an Apple Developer ID, remove this step.
function getRequirement(appId) {
    return `designated => identifier "${appId}"`
}

exports.getRequirement = getRequirement
exports.default = async function (context) {
    if (context.electronPlatformName !== "darwin") return

    const { appInfo, projectDir } = context.packager
    const appPath = join(context.appOutDir, `${appInfo.productFilename}.app`)
    const entitlements = join(projectDir, "scripts", "macos", "entitlements.mac.plist")

    // only the outer app: everything inside keeps the signature electron-builder gave it
    execFileSync("codesign", ["--force", "--sign", "-", "--entitlements", entitlements, "--requirements", `=${getRequirement(appInfo.id)}`, appPath], { stdio: "inherit" })
}
