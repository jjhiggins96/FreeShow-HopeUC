import { describe, expect, it } from "vitest"
import { calculate } from "./math"

describe("calculate", () => {
    it.each([
        ["5", 5],
        ["010", 10],
        [" 1.5 + .5 ", 2],
        ["2 + 3 * 4", 14],
        ["(2 + 3) * 4", 20],
        ["10 - 4 - 3", 3],
        ["7 % 4 / 2", 1.5],
        ["-3 + 5", 2],
        ["4 * -2", -8],
        ["10--4", 14],
        ["2 ** 3 ** 2", 512],
        ["1e3 / 10", 100],
        ["Math.floor(90 / 60)", 1],
        ["max(1, 2 + 3, 4)", 5]
    ])("%s = %d", (expression, result) => expect(calculate(expression)).toBe(result))

    it.each(["", "abc", "10:30", "1 +", "(1", "1 2", "1, 2", "alert(1)", "window.api", "constructor(1)", "fetch('https://example.com')", "(() => 1)()", "Math.constructor(1)", "1; 2", "[].x"])("refuses %s", (expression) => expect(() => calculate(expression)).toThrow())
})
