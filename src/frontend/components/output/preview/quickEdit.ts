import type { Item, Line } from "../../../../types/Show"

// Plain text editing of a textbox, that keeps the formatting & chords of everything that isn't changed.

type LineText = Line["text"][number]

export function isTextbox(item: Item | null | undefined) {
    return !!item && (item.type || "text") === "text"
}

export function linesToPlainText(lines: Line[] | undefined) {
    return (lines || []).map(getValue).join("\n")
}

export function updateLinesText(lines: Line[] | undefined, newText: string): Line[] {
    const oldLines = lines || []
    const oldValues = oldLines.map(getValue)
    const newValues = newText.replaceAll("\r", "").split("\n")

    // unchanged lines at the start & end stay exactly as they are, also when lines are added or removed in between
    const start = countEqual(oldValues, newValues)
    const end = countEqual(oldValues.slice(start).reverse(), newValues.slice(start).reverse())
    const oldEnd = oldLines.length - end

    return newValues.map((value, i) => {
        if (i < start) return oldLines[i]
        if (i >= newValues.length - end) return oldLines[i - newValues.length + oldLines.length]

        if (i < oldEnd) return updateLine(oldLines[i], value)
        return newLine(oldLines[Math.min(i, oldLines.length) - 1] || oldLines[0], value)
    })
}

function getValue(line: Line) {
    return (line?.text || []).map((a) => a?.value || "").join("")
}

function countEqual(a: ArrayLike<string>, b: ArrayLike<string>) {
    const max = Math.min(a.length, b.length)
    let count = 0
    while (count < max && a[count] === b[count]) count++
    return count
}

function newLine(template: Line | undefined, value: string): Line {
    const text = template?.text || []
    return { align: template?.align || "", text: [{ value, style: text[text.length - 1]?.style || "" }] }
}

function updateLine(line: Line, value: string): Line {
    const old = getValue(line)
    if (old === value) return line
    if (!line.text?.length) return { ...line, text: newLine(line, value).text }

    // find the changed part
    const start = countEqual(old, value)
    const end = countEqual([...old.slice(start).split("")].reverse(), [...value.slice(start).split("")].reverse())
    const oldEnd = old.length - end
    const added = value.slice(start, value.length - end)

    // new text gets the style of the text it replaces, or the text before it
    const anchor = oldEnd > start ? start : Math.max(0, start - 1)

    let pos = 0
    let isAdded = false
    let text: LineText[] = line.text.map((part, i) => {
        const partValue = part.value || ""
        const partStart = pos
        const partEnd = (pos += partValue.length)

        const before = partValue.slice(0, Math.max(0, start - partStart))
        const after = partValue.slice(Math.max(0, oldEnd - partStart))
        const addHere = !isAdded && (anchor < partEnd || i === line.text.length - 1)
        if (addHere) isAdded = true

        return { ...part, value: before + (addHere ? added : "") + after }
    })

    const withContent = text.filter((a) => a.value.length)
    text = withContent.length ? withContent : text.slice(0, 1)

    const newLineData: Line = { ...line, text }
    if (line.chords) {
        // keep the chords above the same words
        const moved = value.length - old.length
        newLineData.chords = line.chords.map((chord) => {
            if (chord.pos <= start) return chord
            if (chord.pos >= oldEnd) return { ...chord, pos: chord.pos + moved }
            return { ...chord, pos: Math.min(chord.pos, value.length - end) }
        })
    }

    return newLineData
}
