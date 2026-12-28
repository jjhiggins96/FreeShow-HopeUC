const MAX_ATTEMPTS = 5
const WAIT_TIME = 5 * 60 * 1000

/** Stops a device from guessing a password by trying many of them */
export class LoginLimiter {
    private attempts = new Map<string, { count: number; since: number }>()

    /** Counts an attempt. Returns false when the device has to wait. */
    attempt(address: string, now = Date.now()) {
        for (const [key, value] of this.attempts) {
            if (now - value.since >= WAIT_TIME) this.attempts.delete(key)
        }

        const entry = this.attempts.get(address) || { count: 0, since: now }
        if (entry.count >= MAX_ATTEMPTS) return false

        // the wait starts at the latest attempt
        this.attempts.set(address, { count: entry.count + 1, since: now })
        return true
    }

    succeeded(address: string) {
        this.attempts.delete(address)
    }
}
