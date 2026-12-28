// Builds Hope UC Studio on your own Mac, for when a fix can't wait for GitHub to have a free Mac.
//
// Usage, in Terminal:
//   npm run build:mac             builds the latest version, and can send it to every campus
//   npm run build:mac -- <branch> builds a fix that is still being tested, only for this Mac
//
// It works in a temporary copy of the project, so your own folder is not touched.
// Sending asks first. GitHub then waits for your approval, signs the app and publishes it (.github/workflows/publish-mac-build.yml).
// The signing key is never on this Mac.
const { execFileSync, spawnSync } = require("child_process")
const { createHash } = require("crypto")
const { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statfsSync } = require("fs")
const { homedir, tmpdir } = require("os")
const { join } = require("path")
const { createInterface } = require("readline/promises")
const { nextVersion } = require("./nextVersion")

const REPO = "jjhiggins96/FreeShow-HopeUC"
const RELEASE_BRANCH = "hope-uc-test"
const APP = "Hope UC Studio.app"
const NEEDED_GB = 15

const args = process.argv.slice(2)
// for automatic tests: build one version and stop there
const onlyArch = args.find((a) => a.startsWith("--only="))?.slice("--only=".length)
const branch = args.find((a) => !a.startsWith("--")) || RELEASE_BRANCH
const archs = onlyArch ? [onlyArch] : [process.arch, process.arch === "arm64" ? "x64" : "arm64"]

const work = mkdtempSync(join(tmpdir(), "hope-uc-build-"))
const project = join(work, "project")

function run(command, commandArgs, options = {}) {
    execFileSync(command, commandArgs, { cwd: project, stdio: "inherit", ...options })
}
function read(command, commandArgs, options = {}) {
    return execFileSync(command, commandArgs, { encoding: "utf8", ...options }).trim()
}
function works(command, commandArgs) {
    return spawnSync(command, commandArgs, { stdio: "ignore" }).status === 0
}
function step(text) {
    console.log(`\n=== ${text}`)
}

function checkMac() {
    if (process.platform !== "darwin") throw new Error("This only works on a Mac.")
    if (!["arm64", "x64"].includes(onlyArch || "arm64")) throw new Error("--only has to be arm64 or x64")
    const [major, minor] = process.versions.node.split(".").map(Number)
    if (major < 22 || (major === 22 && minor < 12)) throw new Error(`Node 22.12 or newer is needed, this is ${process.version}. Get it from https://nodejs.org`)
    if (major > 22) console.log(`Note: this is made for Node 22, and you have ${process.version}. If the build stops, install Node 22 and try again.`)
    if (!works("xcode-select", ["-p"])) throw new Error("Apple's command line tools are missing. Run this, then try again:  xcode-select --install")

    // a full disk makes some parts fail without saying why
    const { bavail, bsize } = statfsSync(tmpdir())
    const freeGB = (bavail * bsize) / 1e9
    if (freeGB < NEEDED_GB) throw new Error(`This Mac has ${freeGB.toFixed(1)} GB free, and building needs about ${NEEDED_GB} GB. Make some space in System Settings > General > Storage, then try again.`)
}

// Every release has a tag, and drafts don't. Asking GitHub's website instead fails after a few tries without a sign-in.
function getReleases() {
    return read("git", ["ls-remote", "--tags", "--refs", "origin", "v*"], { cwd: project })
        .split("\n")
        .map((line) => line.split("refs/tags/")[1] || "")
}

function build(arch, version, isFirst) {
    // the chip to get native modules for
    const env = { ...process.env, npm_config_arch: arch, npm_config_target_arch: arch }

    step(`Getting the parts for ${arch === "arm64" ? "Apple silicon (M1 or newer)" : "Intel"}`)
    run("npm", ["ci"], { env })
    if (isFirst) {
        step("Building the app")
        run("npm", ["run", "build"], { env })
    }

    step(`Packaging ${version} for ${arch}`)
    rmSync(join(project, "dist"), { recursive: true, force: true })
    run("npx", ["electron-builder", "--mac", "dmg", `--${arch}`, "--publish", "never", "--config", "config/building/electron-builder.mac.yaml", `-c.extraMetadata.version=${version}`], { env })

    // take the app out of the installer, as that is what people get
    const mount = join(work, "dmg")
    const app = join(work, arch, APP)
    const dmg = `Hope-UC-Studio-mac-${arch}.dmg`
    mkdirSync(join(work, arch), { recursive: true })
    run("hdiutil", ["attach", join("dist", dmg), "-nobrowse", "-quiet", "-mountpoint", mount])
    try {
        run("ditto", [join(mount, APP), app])
    } finally {
        run("hdiutil", ["detach", mount, "-quiet"])
    }

    step(`Checking the app for ${arch}`)
    run("codesign", ["--verify", "--deep", "--strict", app])
    run("bash", ["scripts/macos/checkArch.sh", app, arch], { stdio: ["ignore", "ignore", "inherit"] })
    return { arch, app, dmg }
}

/** ready to use on this Mac, or to copy to another one */
function saveFiles(built, version) {
    const folder = join(homedir(), "Downloads", `Hope UC Studio ${version}`)
    rmSync(folder, { recursive: true, force: true })
    mkdirSync(folder, { recursive: true })

    for (const { arch, app, dmg } of built) {
        copyFileSync(join(project, "dist-done", dmg), join(folder, dmg))
        run("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", app, join(folder, `Hope-UC-Studio-mac-${arch}.zip`)])
    }
    return folder
}

function getChecksums(folder) {
    return readdirSync(folder)
        .filter((name) => /\.(zip|dmg)$/.test(name))
        .sort()
        .map((name) => ({
            name,
            sha256: createHash("sha256")
                .update(readFileSync(join(folder, name)))
                .digest("hex")
        }))
}

async function ask(question) {
    if (!process.stdin.isTTY) return ""
    const terminal = createInterface({ input: process.stdin, output: process.stdout })
    const answer = await terminal.question(question)
    terminal.close()
    return answer.trim().toLowerCase()
}

function checkGitHubLogin() {
    if (!works("gh", ["--version"])) throw new Error("GitHub's Terminal tool is needed to send the app. Install it from https://cli.github.com, run  gh auth login  once, then run this again.")
    if (!works("gh", ["auth", "status", "--hostname", "github.com"])) throw new Error("This Mac is not signed in to GitHub. Run  gh auth login  once, then run this again.")
}

function send(folder, version, commit) {
    const tag = `mac-build-${version}`
    const files = readdirSync(folder)
        .filter((name) => /\.(zip|dmg)$/.test(name))
        .map((name) => join(folder, name))

    // leftovers of an earlier try. Only ever a draft with this name, never a published version.
    if (works("gh", ["release", "view", tag, "--repo", REPO])) {
        if (read("gh", ["release", "view", tag, "--repo", REPO, "--json", "isDraft", "--jq", ".isDraft"]) !== "true") throw new Error(`${tag} is already published`)
        run("gh", ["release", "delete", tag, "--repo", REPO, "--yes"])
    }
    if (works("gh", ["api", `repos/${REPO}/git/ref/tags/${tag}`])) run("gh", ["api", "-X", "DELETE", `repos/${REPO}/git/refs/tags/${tag}`, "--silent"])

    run("gh", ["release", "create", tag, ...files, "--repo", REPO, "--draft", "--target", commit, "--title", `Hope UC Studio ${version}, built on a Mac`, "--notes", "Waiting for approval."])
    // this starts .github/workflows/publish-mac-build.yml
    run("gh", ["api", `repos/${REPO}/git/refs`, "-f", `ref=refs/tags/${tag}`, "-f", `sha=${commit}`, "--silent"])
}

async function main() {
    checkMac()

    step(`Getting the code from ${branch}`)
    execFileSync("git", ["clone", "--quiet", "--branch", branch, `https://github.com/${REPO}.git`, project], { stdio: "inherit" })
    const commit = read("git", ["rev-parse", "HEAD"], { cwd: project })
    const canSend = branch === RELEASE_BRANCH && !onlyArch
    // find out now, not after the build
    if (canSend) checkGitHubLogin()

    const next = nextVersion(JSON.parse(readFileSync(join(project, "package.json"), "utf8")).version, getReleases())
    // a test version comes before the release with the same number, so that one is still offered as an update
    const version = canSend ? next : `${next}-test.${Math.floor(Date.now() / 60_000)}`
    console.log(`Version ${version}, from: ${read("git", ["log", "-1", "--format=%h %s"], { cwd: project })}`)

    const built = []
    mkdirSync(join(project, "dist-done"))
    for (const arch of archs) {
        const result = build(arch, version, !built.length)
        copyFileSync(join(project, "dist", result.dmg), join(project, "dist-done", result.dmg))
        built.push(result)
    }

    const folder = saveFiles(built, version)
    const checksums = getChecksums(folder)

    step(`Hope UC Studio ${version} is ready`)
    console.log(`It's in this folder: ${folder}`)
    console.log("Try it before sending it: quit the app, open the .dmg for your Mac and drag it to Applications.")
    console.log(`\nCommit ${commit}`)
    checksums.forEach(({ name, sha256 }) => console.log(`${sha256}  ${name}`))

    if (!canSend) return console.log(`\nThis was built from "${branch}", so it's only for trying it. Nothing was sent.`)

    console.log(`\nSending makes version ${version} an update for EVERY campus, once you approve it on GitHub.`)
    if ((await ask(`Are you sure? Type "send" to go ahead, or press Return to stop: `)) !== "send") return console.log("Nothing was sent.")

    step("Sending")
    send(folder, version, commit)
    console.log(`\nSent. Compare the codes above with the ones on this page, then approve it there:\nhttps://github.com/${REPO}/actions/workflows/publish-mac-build.yml`)
}

main()
    .catch((err) => {
        console.error(`\nStopped: ${err.message}`)
        process.exitCode = 1
    })
    .finally(() => rmSync(work, { recursive: true, force: true }))
