// Shortcuts for the macOS menu bar items that have none elsewhere in the app (the rest are in shortcuts.ts).
// Keep these the same as the ones shown in menuTemplate.ts.

export interface MenuShortcut {
    id: string
    /** key (letter), or physical key when the character depends on the modifiers */
    key?: string
    code?: string
    shift?: boolean
    alt?: boolean
    ctrl?: boolean
    notInText?: boolean
    repeat?: boolean
}

export const menuShortcuts: MenuShortcut[] = [
    { id: "settings", key: "," },
    // otherwise "history" opens as well
    { id: "hide", key: "h" },
    { id: "hide", key: "h", alt: true },

    { id: "new_event", key: "n", alt: true },
    { id: "new_song", key: "n", shift: true },
    { id: "adjust_timing", key: "t", alt: true },
    { id: "bible", key: "b", shift: true },

    { id: "show", code: "Digit1", ctrl: true },
    { id: "edit", code: "Digit2", ctrl: true },
    { id: "stage", code: "Digit3", ctrl: true },
    { id: "settings", code: "Digit4", ctrl: true },
    { id: "themes", code: "Digit5", ctrl: true },
    { id: "visuals", code: "Digit6", ctrl: true },
    { id: "preview_first", key: "p", alt: true },
    { id: "toggle_events", code: "Digit0", alt: true },
    { id: "media_browser", code: "Digit2", alt: true },

    { id: "toggle_audience", code: "Digit1" },
    { id: "toggle_stage", code: "Digit2" },
    { id: "edit_layouts", code: "Digit4" },
    { id: "configure_screens", code: "Digit1", alt: true },

    { id: "next_item", code: "ArrowDown", notInText: true, repeat: true },
    { id: "previous_item", code: "ArrowUp", notInText: true, repeat: true },
    { id: "clear_all", code: "Backspace", shift: true, notInText: true }
]

type Keys = Pick<KeyboardEvent, "code" | "shiftKey" | "altKey" | "ctrlKey">

/** the letter that belongs to the key, as Option changes the character (Option + N = "˜") */
function getLetter(code: string, key: string) {
    if (/^[a-z,]$/i.test(key)) return key.toLowerCase()
    return code.startsWith("Key") ? code.slice(3).toLowerCase() : ""
}

export function findMenuShortcut(e: Keys, key: string): MenuShortcut | undefined {
    const letter = getLetter(e.code, key)
    return menuShortcuts.find((a) => (a.code ? a.code === e.code : a.key === letter) && !!a.shift === e.shiftKey && !!a.alt === e.altKey && !!a.ctrl === e.ctrlKey)
}
