import { get } from "svelte/store"
import type { LayoutRef, SlideData } from "../../../types/Show"
import { activeShow, showsCache } from "../../stores"
import { getLiveVisuals, getMoods, playMood } from "./visuals"

// A mood on a slide starts when the slide goes live, and keeps playing on the slides after it.

type MediaKind = "background" | "content" | null
type Slides = { data: SlideData }[]

export const getSlideMoodId = (data: SlideData | undefined): string => data?.actions?.slideActions?.find((a) => a?.triggers?.[0] === "start_mood")?.actionValues?.start_mood?.id || ""

/** the mood of this slide, or of the closest one before it (until a slide with a background) */
export function findSlideMood(slides: Slides, index: number, isMood: (id: string) => boolean, getMediaKind: (index: number) => MediaKind) {
    if (!slides[index]) return null
    // the video is what should be seen on this one
    if (getMediaKind(index) === "content") return "video"

    for (let i = index; i >= 0; i--) {
        const { data } = slides[i]
        if (data?.disabled && i !== index) continue

        const moodId = getSlideMoodId(data)
        if (moodId && isMood(moodId)) return { moodId, isOwn: i === index }

        const clearsBackground = data?.actions?.slideActions?.some((a) => ["clear_background", "clear_visuals"].includes(a?.triggers?.[0]))
        if (clearsBackground || getMediaKind(i) === "background") return null
    }
    return null
}

export function getSlideMood(showId: string, index: number, layout: LayoutRef[]) {
    const show = get(showsCache)[showId === "active" ? get(activeShow)?.id || "" : showId]
    const moods = getMoods()
    if (!show || !moods.length) return null

    function getMediaKind(i: number): MediaKind {
        const media = show.media?.[layout[i].data?.background || ""]
        if (media) return media.loop === false || media.muted === false || media.videoType === "foreground" ? "content" : "background"
        // an image in the slide itself is only for that slide
        return i === index && show.slides?.[layout[i].id]?.settings?.backgroundImage ? "background" : null
    }

    return findSlideMood(layout, index, (id) => moods.some((a) => a.id === id), getMediaKind)
}

let current = ""

/** a mood that is tapped stays until the next song, or the next slide with a mood */
export function startSlideMood(showId: string, index: number, layout: LayoutRef[]) {
    const mood = getSlideMood(showId, index, layout)

    // a song can be started from any of its slides
    const song = (showId === "active" ? get(activeShow)?.id : showId) + "_" + (layout[index]?.layoutId || "")
    const isNewSong = song !== current
    // the mood starts on the slide after a video
    current = mood === "video" ? "" : song
    if (!mood || mood === "video") return

    if (mood.isOwn || isNewSong) {
        // they stay black until someone brings them back
        playMood(mood.moodId, true)
        return
    }

    // back from a slide with its own image
    const live = getLiveVisuals()
    if (live?.covered) playMood(live.moodId || mood.moodId, true)
}

/** when everything is cleared, the song can start its mood again */
export const forgetSong = () => (current = "")
