import { describe, expect, it } from "vitest"
import { nextVersion } from "../../../scripts/macos/nextVersion"

describe("nextVersion", () => {
    it("counts up from the latest release", () => {
        expect(nextVersion("1.0.0", ["v1.0.8", "v1.0.10", "v1.0.9", "mac-build-1.0.99", "v2.0.0-beta.1"])).toBe("1.0.11")
    })
    it("uses a bigger version from package.json", () => {
        expect(nextVersion("1.1.0", ["v1.0.10"])).toBe("1.1.0")
        expect(nextVersion("1.0.0", [])).toBe("1.0.0")
    })
})
