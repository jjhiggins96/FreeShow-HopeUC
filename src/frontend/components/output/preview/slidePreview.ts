import { derived, get, writable, type Writable } from "svelte/store"
import type { OutData } from "../../../../types/Output"
import type { LayoutRef, OutBackground, OutSlide } from "../../../../types/Show"
import { outLocked, outputs, overlays, special } from "../../../stores"
import { customActionActivation, slideHasAction } from "../../actions/actions"
import { clone, removeDuplicates } from "../../helpers/array"
import { getActiveOutputs, resolveOutputIds, setOutput } from "../../helpers/output"
import { checkActionTrigger, getSlideBackground, updateOut } from "../../helpers/showActions"
import { _show } from "../../helpers/shows"

// Preview mode: slides are staged in a private preview first, and only reach the outputs with "Go live".
// Keyboard/clicker navigation is not affected, it always controls what is live.

export type StagedSlide = {
    slide: OutSlide
    slideId?: string // used to find the slide again if the layout changes
    background?: OutBackground | null // scripture template background
    play?: () => void // custom output function (scripture)
}

export const previewMode = derived(special, ($special) => !!$special?.previewMode)
export const stagedSlide: Writable<StagedSlide | null> = writable(null)

/** a clip or media file, sent to the preview with a click on its name */
export type StagedMedia = {
    id: string
    getOut: (live: OutData, outputId: string) => OutData
    play: () => void
}
/** works without preview mode as well, as clicking on the picture still plays it right away */
export const stagedMedia: Writable<StagedMedia | null> = writable(null)
// one thing at a time
stagedSlide.subscribe((a) => a && stagedMedia.set(null))

export function stageMedia(data: StagedMedia) {
    stagedSlide.set(null)
    stagedMedia.set(data)
}

/** it was started in another way */
export const unstageMedia = (id: string) => stagedMedia.update((a) => (a?.id === id ? null : a))

export function togglePreviewMode() {
    stagedSlide.set(null)
    stagedMedia.set(null)
    special.update((a) => ({ ...a, previewMode: !a.previewMode }))
}

export function stageShowSlide(showId: string, layout: string, index: number, projectIndex?: number) {
    const slideId = getLayout(showId, layout)[index]?.id
    if (!slideId) return

    const slide: OutSlide = { id: showId, layout, index, line: 0 }
    if (projectIndex !== undefined && projectIndex > -1) slide.projectIndex = projectIndex
    stagedSlide.set({ slide, slideId })
}

function getLayout(showId: string, layout: string | undefined): LayoutRef[] {
    return (
        _show(showId)
            .layouts(layout ? [layout] : "active")
            .ref()?.[0] || []
    )
}

/** follow the staged slide if slides are added, moved or removed. Returns null if it no longer exists */
export function locateStaged(staged: StagedSlide): StagedSlide | null {
    if (staged.slide.id === "temp") return staged

    const layout = getLayout(staged.slide.id, staged.slide.layout)
    const index = findStagedIndex(
        layout.map((a) => a.id),
        staged.slideId,
        staged.slide.index
    )
    if (index < 0) return null
    if (index === staged.slide.index) return staged

    return { ...staged, slide: { ...staged.slide, index } }
}

export function findStagedIndex(slideIds: string[], slideId: string | undefined, index = -1) {
    if (slideIds[index] !== undefined && slideIds[index] === slideId) return index
    return slideIds.findIndex((id) => id === slideId)
}

export function isSameSlide(a: OutSlide | null | undefined, b: OutSlide | null | undefined) {
    if (!a || !b || a.id === "temp" || b.id === "temp") return false
    return a.id === b.id && a.layout === b.layout && a.index === b.index
}

function getTargetOutputIds(staged: StagedSlide) {
    const bindings = staged.slide.id === "temp" ? [] : getLayout(staged.slide.id, staged.slide.layout)[staged.slide.index ?? -1]?.data?.bindings || []
    const boundIds = bindings.length ? resolveOutputIds(bindings) : []
    return boundIds.length ? boundIds : getActiveOutputs(get(outputs), true, false, true)
}

export function getPreviewOutputId(staged: StagedSlide | null) {
    return (staged ? getTargetOutputIds(staged)[0] : "") || getActiveOutputs(get(outputs), true, true, true)[0] || ""
}

/** what the output would look like if the staged slide went live now */
export async function getStagedOut(staged: StagedSlide, outputId: string): Promise<OutData> {
    const live: OutData = clone(get(outputs)[outputId]?.out || {})
    const slide = clone(staged.slide)

    // keep the current line when it's just an edit of the live slide
    if (isSameSlide(live.slide, slide)) {
        slide.line = live.slide!.line
        slide.revealCount = live.slide!.revealCount
        slide.itemClickReveal = live.slide!.itemClickReveal
    }

    const out: OutData = { ...live, slide }

    // foreground media is replaced by a slide
    const liveBackground = live.background
    if (liveBackground?.isStandalone || (liveBackground?.type === "player" && liveBackground.isStandalone !== false)) out.background = null

    if (slide.id === "temp") {
        if (staged.background) out.background = clone(staged.background)
        return out
    }

    const layout = getLayout(slide.id, slide.layout)
    const data = layout[slide.index ?? -1]?.data
    if (!data) return out

    if (data.actions?.clearBackground || slideHasAction(data.actions, "clear_background")) out.background = null
    if (data.actions?.clearOverlays || slideHasAction(data.actions, "clear_overlays")) {
        out.overlays = (live.overlays || []).filter((id) => get(overlays)[id]?.locked)
        out.effects = []
    }

    const background = await getSlideBackground(slide.id, slide.index!, layout, outputId)
    if (background) out.background = background

    if (data.overlays?.length) out.overlays = removeDuplicates([...(out.overlays || []), ...data.overlays])
    if (data.effects?.length) out.effects = removeDuplicates([...(out.effects || []), ...data.effects])

    return out
}

/** send the staged slide to the outputs */
export async function goLive() {
    if (get(outLocked)) return

    const mediaToPlay = get(stagedMedia)
    if (mediaToPlay) {
        stagedMedia.set(null)
        mediaToPlay.play()
        return
    }

    const current = get(stagedSlide)
    const staged = current ? locateStaged(current) : null
    stagedSlide.set(null)
    if (!staged) return

    if (staged.play) {
        staged.play()
        return
    }

    const { slide } = staged
    const outputIds = getTargetOutputIds(staged)

    // already live: only update the content, don't restart timers, audio or actions
    if (outputIds.length && outputIds.every((id) => isSameSlide(get(outputs)[id]?.out?.slide, slide))) {
        await Promise.all(outputIds.map((id) => updateLiveSlide(staged, id)))
        return
    }

    const layout = getLayout(slide.id, slide.layout)
    const index = slide.index!

    customActionActivation("slide_click")
    checkActionTrigger(layout[index]?.data, index)
    // allow custom actions to trigger first
    setTimeout(() => {
        setOutput("slide", clone(slide))
        updateOut(slide.id, index, layout)
    })
}

async function updateLiveSlide(staged: StagedSlide, outputId: string) {
    const live = get(outputs)[outputId]?.out || {}
    const out = await getStagedOut(staged, outputId)

    // the output refreshes its content when the same slide is set again
    setOutput("slide", out.slide, false, outputId)

    if (out.background && out.background.path !== live.background?.path) setOutput("background", out.background, false, outputId)

    const newOverlays = (out.overlays || []).filter((id) => !live.overlays?.includes(id))
    if (newOverlays.length) setOutput("overlays", newOverlays, false, outputId, true)
    const newEffects = (out.effects || []).filter((id) => !live.effects?.includes(id))
    if (newEffects.length) setOutput("effects", newEffects, false, outputId, true)
}
