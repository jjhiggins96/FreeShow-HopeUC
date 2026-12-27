import { openThemes } from "../../themes/openThemes"
import { get } from "svelte/store"
import type { Popups } from "../../../../types/Main"
import type { DrawerTabIds, SideTools } from "../../../../types/Tabs"
import { activeDrawerTab, activePage, activePopup, activeSideTool, audioToolView, drawer, special } from "../../../stores"
import { hexToRgb } from "../../helpers/color"
import { setDrawerTabData } from "../../helpers/historyHelpers"
import { openCalendar } from "../../settings/openSettings"

// COLOR

// Add opacity to each color stop in the gradient (hex, rgb, and rgba)
export function addOpacityToGradient(gradientValue: string, alpha: number) {
    return gradientValue.replace(/(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*\d*\.?\d+)?\s*\))/g, (color) => {
        if (color.startsWith("#")) {
            const rgb = hexToRgb(color)
            if (rgb) {
                return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`
            }
        }
        // Match rgb or rgba and replace with new alpha
        const nums = color.match(/\d+\.?\d*/g)
        if (nums && nums.length >= 3) {
            return `rgba(${nums[0]}, ${nums[1]}, ${nums[2]}, ${alpha})`
        }
        return color
    })
}

// Get the first rgb(a) alpha value from a gradient string
export function getGradientOpacity(gradientValue: string): number {
    // Match rgba(...) or rgb(...)
    const match = gradientValue.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*(\d*\.?\d+))?\s*\)/)
    if (match?.[1] === undefined) return 1
    return parseFloat(match[1])
}

// valueIndex splits
export function parseShadowValue(value): string[] {
    // Handles: text-shadow: 10px 10px 4px #ff0000 65 54 / 0.47
    // Returns: [10px, 10px, 4px, #ff0000, 65, 54, /, 0.47]
    if (!value) return []

    // Remove "inset" first so it doesn't mess up color or other regex checks
    let cleanValue = value.replace(/\binset\b/gi, "").trim()

    // Regex for color (hex, rgb[a], hsl[a], named)
    const colorRegex = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|\b[a-zA-Z]+\b)/
    const match = cleanValue.match(colorRegex)
    if (!match) return cleanValue.split(/\s+/).filter(Boolean)

    const color = match[0]
    const before = cleanValue.slice(0, match.index).trim()
    const after = cleanValue.slice(match.index + color.length).trim()

    let arr: string[] = []
    if (before) arr = arr.concat(before.split(/\s+/).filter(Boolean))
    arr.push(color)
    if (after) arr = arr.concat(after.split(/\s+/).filter(Boolean))

    return arr
}

// DRAWER

const drawerPages: { [key: string]: DrawerTabIds } = {
    shows: "shows",
    media: "media",
    overlays: "overlays",
    effects: "overlays",

    online: "media",
    media_inputs: "media"
}

const sideTools: SideTools[] = ["timer", "actions", "audio", "variables", "obs"]

/** open a tab in the tools panel in the right column */
export function openSideTool(id: SideTools) {
    activePage.set("show")
    activeSideTool.set(id)
    special.update((a) => ({ ...a, sideToolsClosed: false }))
}

export function openAudio(subTab: string, view: "content" | "mixer" = "content") {
    setDrawerTabData("audio", subTab)
    audioToolView.set(view)
    openSideTool("audio")
}

export function openDrawer(id: string, openPopup = false) {
    if (id === "scripture") {
        activePage.set("scripture")
        return
    }

    if (id === "templates") {
        openThemes()
        return
    }

    if (id === "audio" || id === "audio_inputs") {
        openAudio(id === "audio" ? "all" : "inputs")
        return
    }

    if (sideTools.includes(id as SideTools)) {
        openSideTool(id as SideTools)
        if (openPopup) activePopup.set((id === "variables" ? "variable" : id) as Popups)
        return
    }

    if (id === "calendar" || id === "action") {
        openCalendar(id === "action" ? "action" : "event")
        return
    }

    activePage.set("show")

    // set sub tab
    const drawerPageId = drawerPages[id]
    if (!drawerPageId) return

    // first subtab
    if (id === drawerPageId) id = "all"
    else if (id === "media_inputs") id = "inputs"

    if (id) setDrawerTabData(drawerPageId, id)

    activeDrawerTab.set(drawerPageId)

    // open drawer
    if (get(drawer).height <= 40) {
        drawer.set({ height: 300, stored: get(drawer).height })
    }

    if (!openPopup) return

    // create new popup
    activePopup.set(id as Popups)
}

// ADD NEW

export const newDropdown = {
    "new.timer": () => {
        openDrawer("timer", true)
    }
}
