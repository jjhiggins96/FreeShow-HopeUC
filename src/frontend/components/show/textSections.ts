// The text editor shows a whole song as plain text. An empty line ("\n\n") starts a new slide, see formatText().

const SLIDE_GAP = "\n\n"
// same rule as getSlide(): a first line with only [Name], but not a textbox like [#1]
const GROUP_LINE = /^\[(?!#\d)[^\]]*\]\s*$/

const GROUP = "\\[(?!#\\d)[^\\]\\n]*\\][^\\S\\n]*"
// empty lines right below a group, the text after them still belongs to the group (unless that is a new group)
const BELOW_GROUP = `(?<=^|\\n\\n)(${GROUP})\\n{2,}(?!\\n|${GROUP}(?:\\n|$))`

/** The position of each empty line that starts a new slide */
function getSlideGaps(text: string) {
    return [...text.matchAll(new RegExp(`${BELOW_GROUP}|\\n\\n`, "g"))].filter((match) => match[1] === undefined).map((match) => match.index || 0)
}

/** Mark the empty line between every slide, the text itself stays the same */
export function markSlideGaps(text: string, marker: string) {
    let result = ""
    let position = 0
    getSlideGaps(text).forEach((index) => {
        result += text.slice(position, index + 1) + marker
        position = index + 1
    })
    return result + text.slice(position)
}

/** Keep the text of a group right underneath it, so extra new lines don't leave the group on an empty slide */
export function joinGroupsWithText(text: string) {
    return text.replace(new RegExp(BELOW_GROUP, "g"), "$1\n").replace(new RegExp(`\\n{3,}(?=${GROUP}(?:\\n|$))`, "g"), SLIDE_GAP)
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

    // find the section, the empty line above a section is a part of it
    const gaps = getSlideGaps(text)
    const next = gaps.findIndex((index) => caret <= index)
    const previousGap = gaps[(next < 0 ? gaps.length : next) - 1]
    let start = previousGap === undefined ? 0 : previousGap + SLIDE_GAP.length
    let section = text.slice(start, next < 0 ? undefined : gaps[next])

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
