import { get } from "svelte/store"
import { uid } from "uid"
import type { ProjectShowRef } from "../../../types/Projects"
import type { Item, Show } from "../../../types/Show"
import { ShowObj } from "../../classes/Show"
import { generateScriptureShowFromReference, loadJsonBible, resolveScriptureReference } from "../../components/drawer/bible/scripture"
import { history } from "../../components/helpers/history"
import { getProjectName } from "../../components/helpers/historyHelpers"
import { checkName } from "../../components/helpers/show"
import { similarity } from "../../converters/txt"
import { activePage, activeProject, activeRename, activeScripture, activeShow, categories, drawerTabsData, projects, projectView, scriptures, shows, templates } from "../../stores"
import { matchSong, textToSlides, type Draft } from "./draft"

/** "new" = new event, "current" = the open event, "library" = only create the shows */
export type DraftTarget = "new" | "current" | "library"

export function getSongLibrary() {
    return Object.entries(get(shows))
        .filter(([_, show]) => show?.name && show.category !== "scripture" && !get(categories)[show.category || ""]?.isArchive)
        .map(([id, show]) => ({ id, name: show.name, category: show.category }))
}

/** only the songs, as other shows could have private names */
export function getSongTitles() {
    return getSongLibrary()
        .filter((a) => a.category === "song" || get(categories)[a.category || ""]?.icon === "song")
        .map((a) => a.name)
}

export function findSong(title: string) {
    return matchSong(title, getSongLibrary(), similarity)
}

// the bible that is selected in the app, or the first one
function getBibleId() {
    const selected = get(drawerTabsData).scripture?.activeSubTab || ""
    if (get(scriptures)[selected]) return selected
    return Object.keys(get(scriptures))[0] || ""
}

/** check that the app has the text, as AI can make up verses that don't exist */
export async function hasScripture(reference: string) {
    const id = getBibleId()
    if (!id) return false

    try {
        const resolved = await resolveScriptureReference(reference, id)
        if (!resolved?.verses.length) return false

        const bible = await loadJsonBible(get(scriptures)[id]?.collection?.versions?.[0] || id)
        const book = await bible?.getBook(resolved.book)
        const chapter = await book?.getChapter(resolved.chapter)
        const numbers = (chapter?.data?.verses || []).map((a) => Number(a.number))
        return resolved.verses.every((verse) => numbers.includes(Number(verse)))
    } catch (err) {
        console.error("Could not check scripture reference:", err)
        return false
    }
}

async function createScripture(reference: string): Promise<Show | null> {
    if (!(await hasScripture(reference))) return null

    // the show is created from the selected bible & verses, so put back what was selected
    const previousTab = get(drawerTabsData).scripture
    const previousScripture = get(activeScripture)
    const bibleId = getBibleId()
    if (previousTab?.activeSubTab !== bibleId) drawerTabsData.update((a) => ({ ...a, scripture: { ...(a.scripture || { enabled: true }), activeSubTab: bibleId } }))

    try {
        return await generateScriptureShowFromReference(reference)
    } finally {
        activeScripture.set(previousScripture)
        if (previousTab && previousTab.activeSubTab !== bibleId) drawerTabsData.update((a) => ({ ...a, scripture: previousTab }))
    }
}

function createSlides(name: string, text: string): Show {
    const category = get(categories).presentation ? "presentation" : null
    const template = get(categories)[category || ""]?.template || (get(templates).default ? "default" : false)

    const layoutId = uid()
    const show: Show = new ShowObj(false, category, layoutId, Date.now(), template)
    show.name = name

    textToSlides(text).forEach((slideText) => {
        const id = uid()
        const lines = slideText.split("\n").map((value) => ({ align: "", text: [{ value: value.trim(), style: "" }] }))
        const items: Item[] = [{ style: "", align: "", lines }]
        show.slides[id] = { group: "", color: null, settings: {}, notes: "", items }
        show.layouts[layoutId].slides.push({ id })
    })

    return show
}

/** returns the bible references that couldn't be found */
export async function createDraft(draft: Draft, target: DraftTarget) {
    const newShows: { id: string; show: Show }[] = []
    const refs: ProjectShowRef[] = []
    const missing: string[] = []

    const addShow = (show: Show, name: string) => {
        const id = uid()
        // two new shows can't have the same name
        const usedNames = newShows.map((a) => a.show.name.toLowerCase())
        const uniqueName = checkName(name)
        let newName = uniqueName
        for (let i = 2; usedNames.includes(newName.toLowerCase()); i++) newName = checkName(`${uniqueName} (${i})`)

        newShows.push({ id, show: { ...show, name: newName } })
        refs.push({ id, type: "show" })
    }

    for (const item of draft.items) {
        const title = item.title.trim()

        if (item.type === "slides") {
            const slides = textToSlides(item.text)
            if (slides.length) addShow(createSlides(title, item.text), title || slides[0].split("\n")[0])
        } else if (item.type === "scripture") {
            const show = title ? await createScripture(title) : null
            if (show) {
                addShow(show, show.name)
            } else if (title) {
                missing.push(title)
                refs.push({ id: uid(5), type: "show_placeholder", name: title })
            }
        } else if (item.type === "song") {
            const song = findSong(title)
            if (song) refs.push({ id: song.id, type: "show" })
            // can be clicked to choose a song
            else if (title) refs.push({ id: uid(5), type: "show_placeholder", name: title })
        } else if (title) {
            refs.push({ id: uid(5), type: "section", name: title })
        }
    }

    if (newShows.length) history({ id: "SHOWS", newData: { data: newShows } })

    const projectId = get(activeProject) || ""
    if (target === "current" && get(projects)[projectId]) {
        const existing = get(projects)[projectId].shows || []
        history({ id: "UPDATE", newData: { key: "shows", data: [...existing, ...refs] }, oldData: { id: projectId }, location: { page: "show", id: "project_key" } })
    } else if (target !== "library") {
        const parent = get(projects)[projectId]?.parent || "/"
        const project = { name: draft.name.trim() || getProjectName(parent), created: Date.now(), modified: Date.now(), used: Date.now(), parent, shows: refs }
        history({ id: "UPDATE", newData: { data: project }, oldData: { id: uid() }, location: { page: "show", id: "project" } })
        activeRename.set(null)
    }

    // open it for editing, this does not change what's on the screens
    activePage.set("show")
    if (target === "library") {
        if (newShows[0]) activeShow.set({ id: newShows[0].id, type: "show" })
    } else {
        projectView.set(false)
        const index = (target === "current" ? get(projects)[projectId]?.shows?.length || 0 : refs.length) - refs.length
        const first = refs.findIndex((a) => a.type === "show")
        if (first > -1) activeShow.set({ ...refs[first], index: index + first })
    }

    return missing
}
