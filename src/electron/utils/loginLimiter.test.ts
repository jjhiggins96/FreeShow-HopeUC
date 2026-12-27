import { describe, expect, it } from "vitest"
import { LoginLimiter } from "./loginLimiter"

const MINUTE = 60 * 1000

function tryTimes(limiter: LoginLimiter, address: string, times: number, now = 0) {
    return Array.from({ length: times }, () => limiter.attempt(address, now)).filter(Boolean).length
}

describe("LoginLimiter", () => {
    it("stops a device after five attempts, and lets it try again later", () => {
        const limiter = new LoginLimiter()
        expect(tryTimes(limiter, "phone", 100)).toBe(5)
        expect(limiter.attempt("phone", 4 * MINUTE)).toBe(false)
        expect(tryTimes(limiter, "phone", 100, 5 * MINUTE)).toBe(5)
    })

    it("does not stop other devices", () => {
        const limiter = new LoginLimiter()
        tryTimes(limiter, "phone", 100)
        expect(limiter.attempt("tablet", 0)).toBe(true)
    })

    it("starts over after the right password", () => {
        const limiter = new LoginLimiter()
        tryTimes(limiter, "phone", 4)
        limiter.succeeded("phone")
        expect(tryTimes(limiter, "phone", 100)).toBe(5)
    })
})
