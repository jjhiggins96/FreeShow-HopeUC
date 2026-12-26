// "Build with AI": prompt, response format & clean up of the draft (nothing is created here, see createDraft.ts)

export type BuilderMode = "service" | "slides"
export type DraftItemType = "section" | "song" | "scripture" | "slides"

export interface DraftItem {
    id: string
    type: DraftItemType
    title: string // the bible reference if scripture
    text: string // slides only, a blank line starts a new slide
}

export interface Draft {
    name: string
    items: DraftItem[]
}

const ITEM_TYPES: DraftItemType[] = ["section", "song", "scripture", "slides"]

export const MAX_SONG_TITLES = 500

// every key is required, because that's needed for strict schemas (OpenAI)
export const DRAFT_SCHEMA = {
    type: "object",
    properties: {
        name: { type: "string", description: "Short name of the event, or empty if the notes don't suggest one" },
        items: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    type: { type: "string", enum: ITEM_TYPES },
                    title: { type: "string", description: "Section name, song title, Bible reference, or name of the slides" },
                    slides: { type: "array", items: { type: "string" }, description: "Text of each slide. Only for type 'slides', otherwise empty" }
                },
                required: ["type", "title", "slides"],
                additionalProperties: false
            }
        }
    },
    required: ["name", "items"],
    additionalProperties: false
}

const SHARED_RULES = `Item types:
- "section": a heading that divides the service, e.g. "Worship" or "Message". Title only.
- "song": a song to sing. Title only. The app finds the lyrics in the church's own library.
- "scripture": a Bible reading. The title is only the reference, in the form "John 3:16-18", within one chapter. The app looks up the text. Use one item per passage.
- "slides": text slides such as announcements, sermon points, prayers or a welcome. Put the text of each slide in "slides".

Rules:
- Never write song lyrics, and never write out Bible text. Use "song" and "scripture" items instead. The only exception is text the user pasted in themselves, which you can split into slides.
- When a song in the notes is in the library list, use the title exactly as it is in the list. Never add a song that isn't in the notes or in the library list.
- Slides are read from the back of a room: one idea per slide, a short heading on the first line, then at most 5 short lines. Use line breaks within a slide, but no blank lines, no markdown and no bullet characters.
- Keep names, dates, times and prices exactly as given. Never invent details. If something needed is missing, leave it out.
- Write in the same language as the notes.`

export function getSystemPrompt(mode: BuilderMode) {
    const task =
        mode === "service"
            ? "You turn a church volunteer's description or notes into a draft service order for their presentation software. Keep the order the notes give. Add section headings where they help. Only add parts the user asked for or clearly implied."
            : 'You turn a church volunteer\'s description or notes into presentation slides. Return "slides" items, normally just one, holding all the slides in order. Only add a "scripture" item if the user asks for a Bible passage to be shown. Do not add sections.'

    return `${task}\n\n${SHARED_RULES}`
}

export function getPrompt(notes: string, songTitles: string[], previous?: { draft: Draft; change: string } | null) {
    let prompt = `<notes>\n${notes.trim()}\n</notes>`
    if (songTitles.length) prompt += `\n\n<song_library>\n${songTitles.slice(0, MAX_SONG_TITLES).join("\n")}\n</song_library>`

    if (previous) {
        const draft = { name: previous.draft.name, items: previous.draft.items.map(({ type, title, text }) => ({ type, title, slides: type === "slides" ? textToSlides(text) : [] })) }
        prompt += `\n\n<current_draft>\n${JSON.stringify(draft)}\n</current_draft>\n\nMake this change to the current draft, and return the whole draft. Leave everything else as it is:\n<change>\n${previous.change.trim()}\n</change>`
    }

    return prompt
}

/** returns null if the response can't be used */
export function parseDraft(response: string, createId: () => string): Draft | null {
    let data: any
    try {
        // some models wrap it in a code block
        data = JSON.parse(response.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""))
    } catch {
        return null
    }
    if (!Array.isArray(data?.items)) return null

    const items: DraftItem[] = []
    data.items.forEach((item: any) => {
        if (!ITEM_TYPES.includes(item?.type)) return

        const title = typeof item.title === "string" ? item.title.trim() : ""
        const slides: string[] = item.type === "slides" && Array.isArray(item.slides) ? item.slides.filter((a: any) => typeof a === "string") : []
        const text = slidesToText(slides)
        if (!title && !text) return

        items.push({ id: createId(), type: item.type, title, text })
    })
    if (!items.length) return null

    return { name: typeof data.name === "string" ? data.name.trim() : "", items }
}

export function slidesToText(slides: string[]) {
    return slides
        .map((slide) =>
            slide
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .join("\n")
        )
        .filter(Boolean)
        .join("\n\n")
}

export function textToSlides(text: string) {
    return text
        .replaceAll("\r", "")
        .split(/\n\s*\n/)
        .map((slide) => slide.trim())
        .filter(Boolean)
}

// SONGS

function normalizeTitle(title: string) {
    return title
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
}

// "Way Maker (Live) - Leeland" = "Way Maker"
function removeTitleExtras(title: string) {
    return title.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s[-–—|]\s.*$/, "")
}

/** find the song in the library, either the same title, or just spelled a little differently */
export function matchSong(title: string, library: { id: string; name: string }[], similarity: (a: string, b: string) => number) {
    const wanted = normalizeTitle(title)
    if (!wanted) return null

    const exact = library.find((a) => normalizeTitle(a.name) === wanted)
    if (exact) return exact

    const wantedShort = normalizeTitle(removeTitleExtras(title))
    let best: { id: string; name: string } | null = null
    let bestScore = 0.85
    library.forEach((song) => {
        const name = normalizeTitle(removeTitleExtras(song.name))
        if (!name) return

        const score = name === wantedShort ? 1 : similarity(name, wantedShort)
        if (score <= bestScore) return
        best = song
        bestScore = score
    })
    return best as { id: string; name: string } | null
}
