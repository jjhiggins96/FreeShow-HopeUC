import type { Metadata } from "./Settings"

export interface Categories {
    [key: string]: Category
}
export interface Category {
    name: string
    icon?: null | string
    path?: string
    id?: string
    mediaType?: "background" | "foreground"
    url?: string
    default?: boolean
    description?: string
    isArchive?: boolean
    parent?: string // the folder it is in (slide themes & show categories)
    tags?: string[] // currently for player videos
    metadata?: Metadata // show category
    action?: string // trigger custom action on content presentation
    template?: string // set a custom template all shows within this category will use by default (if no other template is set)
    submenu?: { options: any[] } // open a submenu of options (tags)
    openTrigger?: Function // trigger a custom function
}

export interface PlayerVideos {
    [key: string]: PlayerVideo
}
export interface PlayerVideo extends Category {
    type?: "youtube" | "vimeo" | "website"
    thumbnail?: string
    thumbnailUpdated?: number
}

export interface BibleCategories extends Category {
    customName?: string
    api?: boolean
    metadata?: { [key: string]: string } // metadata information
    copyright?: string // API copyright information (should move to metadata)
    attributionRequired?: boolean // API needs attribution
    attributionString?: string // API needs custom attribution
    favorite?: boolean // marked as favorite
    collection?: {
        versions: string[]
        previewIndex?: number
        offsets?: { [key: string]: number }
    }
}

export interface TabsObj {
    [key: string]: {
        name: string
        icon: string
        disabled?: boolean
        data?: string | number // extra info to show in the tab
        remove?: boolean
        overflow?: boolean
        tooltip?: string // custom tooltip
    }
}

export interface DrawerTabs {
    [key: string]: {
        enabled: boolean
        activeSubTab: null | string
        openedSubSubTab?: { [key: string]: string } // media "Online"/"Screens" sub tabs
        openedSubmenus?: string[] // submenu (action tags) opened/closed state (contains activeSubTab ids)
        activeSubmenu?: string // active submenu if any
    }
}

export type DrawerTabIds = "shows" | "media" | "overlays" | "audio" | "scripture" | "calendar" | "timers" | "templates" | "functions"
/** tabs in the tools panel at the bottom of the right column (show page) */
export type SideTools = "timer" | "actions" | "audio" | "overlays" | "stage" | "visuals" | "variables" | "obs"
export type SettingsTabs = "general" | "files" | "display_settings" | "looks" | "audio" | "styles" | "connection" | "profiles" | "theme" | "ai" | "other" // "calendar"

// "theme" & "ai" are hidden: theme is a dropdown in "general", and Smart features are turned off (see updateSettings.ts)
// add them back here to show the pages again (also in the macOS menu bar)
// "looks" & "other" (advanced) have their own windows (opened from Screens & Help in the macOS menu bar)
// "styles" are called screen themes, and are on the Themes page (components/themes)
export const settingsTabs: SettingsTabs[] = ["general", "display_settings", "audio", "connection", "files", "profiles"]

export type TopViews = "show" | "edit" | "reflow" | "draw" | "stage" | "scripture" | "calendar" | "themes" | "visuals" | "settings"
export type EditMode = "default" | "chords" | "text_edit"
