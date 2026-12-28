// The same rule as "Pick version" in .github/workflows/mac-app.yml:
// one up from the latest release, unless package.json has a bigger version.
const parse = (version) => version.split(".").map(Number)

function isBigger(a, b) {
    const [x, y] = [parse(a), parse(b)]
    const different = x.findIndex((value, i) => value !== y[i])
    return different !== -1 && x[different] > y[different]
}

function nextVersion(packageVersion, tags) {
    const released = tags.map((tag) => /^v(\d+\.\d+\.\d+)$/.exec(tag)?.[1]).filter(Boolean)
    const latest = released.reduce((a, b) => (!a || isBigger(b, a) ? b : a), "")
    if (!latest || isBigger(packageVersion, latest)) return packageVersion

    const [major, minor, patch] = parse(latest)
    return `${major}.${minor}.${patch + 1}`
}

module.exports = { nextVersion }
