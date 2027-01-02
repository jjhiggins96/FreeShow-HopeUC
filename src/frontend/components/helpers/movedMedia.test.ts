import { describe, expect, it } from "vitest"
import { addMoves, followMoves } from "./movedMedia"

describe("followMoves", () => {
    it("follows a file through every move, and folders that were renamed", () => {
        const moves = [
            { from: "/bin/Cross.png", to: "/bin/Easter/Cross.png" },
            { from: "/bin/Easter", to: "/bin/Easter 2027" }
        ]
        expect(followMoves("/bin/Cross.png", moves)).toBe("/bin/Easter 2027/Cross.png")
        expect(followMoves("/bin/Easter/Cross.png", moves)).toBe("/bin/Easter 2027/Cross.png")
        expect(followMoves("C:\\bin\\A\\x.mp4", [{ from: "C:\\bin\\A", to: "C:\\bin\\B" }])).toBe("C:\\bin\\B\\x.mp4")
    })
    it("leaves others alone", () => {
        expect(followMoves("/bin/Easter eggs.png", [{ from: "/bin/Easter", to: "/bin/B" }])).toBe("/bin/Easter eggs.png")
    })
    it("keeps the newest", () => {
        const many = Array.from({ length: 1000 }, (_, i) => ({ from: `${i}`, to: "a" }))
        const moves = addMoves(many, [{ from: "new", to: "b" }])
        expect(moves).toHaveLength(1000)
        expect(moves[999].from).toBe("new")
    })
})
