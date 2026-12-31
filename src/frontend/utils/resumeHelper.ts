import type { ResumeData } from "../../types/Main"
import type { Outputs } from "../../types/Output"

const MAX_AGE = 10 * 60 * 1000

/** Opening the same version again is a normal start, that should not put anything on the screens */
export function canResume(data: ResumeData, currentVersion: string, now: number) {
    const age = now - data.closedAt
    return !!data.version && data.version !== currentVersion && age >= 0 && age < MAX_AGE
}

export function getLive(outputs: Outputs, getVideoTime: (path: string, outputId: string) => number) {
    const live: ResumeData["live"] = {}

    Object.entries(outputs).forEach(([id, { out }]) => {
        if (!out) return
        const { background, visuals, visualsEffect, slide, overlays, effects } = out
        const current: ResumeData["live"][string] = {}

        if (background) {
            current.background = { ...background }
            // a video continues where it was
            const path = background.path || background.id || ""
            const time = background.loop ? 0 : getVideoTime(path, id)
            if (time) current.background.startAt = time
        }
        if (visuals) current.visuals = visuals
        if (visualsEffect) current.visualsEffect = visualsEffect
        // PowerPoint and Keynote have to be started again
        if (slide && slide.type !== "ppt") current.slide = slide
        if (overlays?.length) current.overlays = overlays
        if (effects?.length) current.effects = effects

        if (Object.keys(current).length) live[id] = current
    })

    return live
}
