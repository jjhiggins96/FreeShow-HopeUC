// The text editor shows a whole song as plain text. An empty line ("\n\n") starts a new slide, see formatText().

const SLIDE_GAP = "\n\n"
// same rule as getSlide(): a first line with only [Name], but not a textbox like [#1]
const GROUP_LINE = /^\[(?!#\d)[^\]]*\]\s*$/

const GROUP = "\\[(?!#\\d)[^\\]\\n]*\\][^\\S\\n]*"
// empty lines right below a group, the text after them still belongs to the group (unless that is a new group)
const BELOW_GROUP = `(?<=^|\\n\\n)(${GROUP})\\n{2,}(?!\\n|${GROUP}(?:\\n|$))`

/** Every place with empty lines between slides: "\n\n" is one new slide, "\n\n\n\n" is two, any odd new line is extra */
function getEmptyLines(text: string) {
    return [...text.matchAll(new RegExp(`${BELOW_GROUP}|\\n{2,}`, "g"))].filter((match) => match[1] === undefined).map((match) => ({ index: match.index || 0, length: match[0].length }))
}

/** Mark the empty line between every slide, the text itself stays the same */
export function markSlideGaps(text: string, marker: string, caret = -1) {
    let result = ""
    let position = 0
    getEmptyLines(text).forEach(({ index, length }) => {
        // with an extra empty line the mark is below it, so a new line at the end of a slide stays above the mark,
        // but not on the line with the text cursor
        const caretLine = caret - index
        const caretOnMark = caretLine > 0 && caretLine <= length && caretLine % 2 === 0
        const first = length % 2 === 1 && !caretOnMark ? 2 : 1

        for (let line = first; line < length; line += 2) {
            result += text.slice(position, index + line) + marker
            position = index + line
        }
    })
    return result + text.slice(position)
}

/** Remove empty lines that are not a new slide: right below a group (its text belongs to it), or one extra between slides */
export function removeExtraLines(text: string) {
    return text
        .replace(new RegExp(BELOW_GROUP, "g"), "$1\n")
        .replace(new RegExp(`\\n{3,}(?=${GROUP}(?:\\n|$))`, "g"), SLIDE_GAP)
        .replace(/\n{3,}/g, (lines) => (lines.length % 2 ? lines.slice(1) : lines))
}

export type TextReplacement = { start: number; end: number; insert: string; caret: number }

/** Place a group above the section with the text cursor, or change the group if it has one already */
export function getGroupReplacement(text: string, caret: number, groupName: string): TextReplacement {
    const header = `[${groupName}]`

    // cursor on a new line below all the text: start a new section
    if (caret === text.length && text.endsWith("\n") && text.trim()) {
        const insert = `${text.endsWith(SLIDE_GAP) ? "" : "\n"}${header}\n`
        return { start: caret, end: caret, insert, caret: caret + insert.length }
    }

    const emptyLines = getEmptyLines(text)

    // the same for a new line at the end of a slide
    if (emptyLines.some(({ index, length }) => length % 2 === 1 && caret === index + 1)) {
        const insert = `\n${header}\n`
        return { start: caret, end: caret, insert, caret: caret + insert.length }
    }

    // find the section, the empty line above a section is a part of it
    const gaps = emptyLines.flatMap(({ index, length }) => Array.from({ length: Math.floor(length / 2) }, (_, i) => index + i * 2))
    const next = gaps.findIndex((index) => caret <= index)
    const previousGap = gaps[(next < 0 ? gaps.length : next) - 1]
    let start = previousGap === undefined ? 0 : previousGap + SLIDE_GAP.length
    let section = text.slice(start, next < 0 ? undefined : gaps[next])

    // extra empty lines would separate the group from its text
    const extraLines = section.match(/^\n+/)?.[0].length || 0
    start += extraLines
    section = section.slice(extraLines)

    const firstLine = section.split("\n")[0]
    if (GROUP_LINE.test(firstLine)) {
        const end = start + firstLine.length
        const newCaret = caret > end ? caret + header.length - firstLine.length : start + header.length
        return { start, end, insert: header, caret: newCaret }
    }

    const insert = `${header}\n`
    return { start, end: start, insert, caret: Math.max(caret, start) + insert.length }
}
