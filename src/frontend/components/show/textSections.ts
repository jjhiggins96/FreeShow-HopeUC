// The text editor shows a whole song as plain text. An empty line ("\n\n") starts a new slide, see formatText().

const SLIDE_GAP = "\n\n"
// same rule as getSlide(): a first line with only [Name], but not a textbox like [#1]
const GROUP_LINE = /^\[(?!#\d)[^\]]*\]\s*$/

/** Add some HTML in the empty line between every slide, the text itself stays the same */
export function markSlideGaps(html: string, marker: string) {
    return html.split(SLIDE_GAP).join(`\n${marker}\n`)
}

export type TextReplacement = { start: number; end: number; insert: string; caret: number }

/** Place a group above the section with the text cursor, or change the group if it has one already */
export function getGroupReplacement(text: string, caret: number, groupName: string): TextReplacement {
    const header = `[${groupName}]`

    // cursor on a new line below all the text: start a new section
    const isNewLine = caret === text.length && text.endsWith("\n") && !text.endsWith(SLIDE_GAP) && !!text.trim()
    if (isNewLine) {
        const insert = `\n${header}\n`
        return { start: caret, end: caret, insert, caret: caret + insert.length }
    }

    // find the section, the empty line above a section is a part of it
    let start = 0
    let section = ""
    for (section of text.split(SLIDE_GAP)) {
        if (caret <= start + section.length) break
        start += section.length + SLIDE_GAP.length
    }

    // extra empty lines would separate the group from its text
    const emptyLines = section.match(/^\n+/)?.[0].length || 0
    start += emptyLines
    section = section.slice(emptyLines)

    const firstLine = section.split("\n")[0]
    if (GROUP_LINE.test(firstLine)) {
        const end = start + firstLine.length
        const newCaret = caret > end ? caret + header.length - firstLine.length : start + header.length
        return { start, end, insert: header, caret: newCaret }
    }

    const insert = `${header}\n`
    return { start, end: start, insert, caret: Math.max(caret, start) + insert.length }
}
