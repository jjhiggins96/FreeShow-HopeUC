import type { SettingsTabs } from "../../../types/Tabs"

/** what can be found on each page (language ids, or names that are the same in all languages) */
const pageContent: { [key in SettingsTabs]?: string[] } = {
    general: ["settings.language", "settings.theme", "app_update.get_latest", "settings.calendar", "service_mode.pin", "settings.disable_labels", "settings.full_colors", "settings.next_item_on_last_slide", "settings.slide_number_keys", "settings.auto_shortcut_first_letter", "popup.manage_metadata", "popup.manage_dynamic_values", "popup.manage_emitters", "popup.manage_fonts", "popup.manage_icons", "popup.manage_colors"],
    display_settings: ["settings.output_screen", "settings.always_on_top", "settings.display_mode", "settings.active_style", "stage.stage_layout", "NDI®", "Blackmagic", "RTMP"],
    looks: ["looks.default", "looks.new"],
    styles: ["edit.background_color", "edit.background_media", "popup.transition", "edit.media_fit", "settings.aspect_ratio", "settings.active_layers", "settings.lines", "meta.display_metadata"],
    connection: ["Planning Center", "RemoteShow", "StageShow", "ControlShow", "OutputShow", "settings.port", "popup.sync_folders"],
    files: ["settings.autosave", "settings.auto_backup", "settings.backup_all", "settings.restore", "settings.data_location", "settings.cloud", "media.media_sync_folder"],
    profiles: ["profile.auto_open_last_used"],
    other: ["popup.performance", "settings.disable_hardware_acceleration", "settings.auto_error_reporting", "settings.popup_before_close", "actions.open_error_log"]
}

export type SettingsMatch = { tab: SettingsTabs; found: string[] }

/** pages with a matching name (first), or with matching content */
export function searchSettings(tabs: SettingsTabs[], value: string, translate: (id: string) => string): SettingsMatch[] {
    const search = value.trim().toLowerCase()
    if (!search) return tabs.map((tab) => ({ tab, found: [] }))

    const matches = (name: string) => name.toLowerCase().includes(search)
    // names without a translation are used as they are
    const getName = (id: string) => (/^[a-z_]+\.\w+$/.test(id) ? translate(id) : id)

    const list = tabs.map((tab) => ({ tab, nameMatches: matches(translate(`settings.${tab}`)), found: (pageContent[tab] || []).map(getName).filter(matches) }))
    return [...list.filter((a) => a.nameMatches), ...list.filter((a) => !a.nameMatches && a.found.length)].map(({ tab, found }) => ({ tab, found }))
}
