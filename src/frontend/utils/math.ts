// Calculates number inputs, timers and variable expressions such as "(10 + 5) * 60" or "Math.floor(90 / 60)".
// The text can come from an imported file or a connected device, so it's never run as code.

const FUNCTIONS = ["abs", "ceil", "floor", "round", "trunc", "sign", "sqrt", "min", "max", "pow"] as const
const TOKEN = /\s*(?:((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)|(\*\*|[-+*/%(),])|(?:Math\.)?([a-z]+)(?=\s*\())/iy

/** Throws when the expression is not a calculation */
export function calculate(expression: string): number {
    const tokens = tokenize(expression)
    let index = 0

    const result = sum()
    if (index < tokens.length) throw new Error(`Unexpected: ${tokens[index]}`)
    return result

    function take(...options: string[]) {
        const token = tokens[index]
        if (typeof token !== "string" || !options.includes(token)) return ""
        index++
        return token
    }

    function expect(token: string) {
        if (!take(token)) throw new Error(`Expected: ${token}`)
    }

    function sum(): number {
        let value = product()
        let operator: string
        while ((operator = take("+", "-"))) value = operator === "+" ? value + product() : value - product()
        return value
    }

    function product(): number {
        let value = signed()
        let operator: string
        while ((operator = take("*", "/", "%"))) {
            const next = signed()
            value = operator === "*" ? value * next : operator === "/" ? value / next : value % next
        }
        return value
    }

    function signed(): number {
        const operator = take("+", "-")
        if (operator) return operator === "-" ? -signed() : signed()
        return power()
    }

    function power(): number {
        const base = single()
        return take("**") ? base ** signed() : base
    }

    function single(): number {
        const token = tokens[index]
        if (typeof token === "number") {
            index++
            return token
        }

        const name = FUNCTIONS.find((a) => a === token)
        if (name) index++

        expect("(")
        const values = [sum()]
        while (name && take(",")) values.push(sum())
        expect(")")

        return name ? (Math[name] as (...args: number[]) => number)(...values) : values[0]
    }
}

function tokenize(expression: string) {
    const text = expression.trim()
    const tokens: (number | string)[] = []

    TOKEN.lastIndex = 0
    while (TOKEN.lastIndex < text.length) {
        const match = TOKEN.exec(text)
        if (!match) throw new Error(`Not a calculation: ${expression}`)
        tokens.push(match[1] ? Number(match[1]) : match[2] || match[3])
    }

    return tokens
}
