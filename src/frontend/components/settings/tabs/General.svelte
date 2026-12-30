<script lang="ts">
    import { dictionary, fullColors, groups, labelsDisabled, language, os, special, timeFormat } from "../../../stores"
    import { getLanguageList, setLanguage, translateText } from "../../../utils/language"
    import { getAccess, isGroupHidden } from "../../../utils/profile"
    import { sortByName } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import Title from "../../input/Title.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialPopupButton from "../../inputs/MaterialPopupButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import AppUpdate from "../AppUpdate.svelte"
    import { enterServiceMode, serviceMode } from "../../main/serviceMode"
    import { openCalendar } from "../openSettings"

    function updateSpecial(value: any, key: string, allowEmpty = false) {
        special.update((a) => {
            if (!allowEmpty && !value) delete a[key]
            else a[key] = value

            return a
        })
    }

    // WIP set calendar starting day
    // WIP change date format (DD.MM.YYYY, YYYY-MM-DD)

    $: groupsString = updateGroups($groups, $dictionary)
    function updateGroups(groups: any, _updater: any) {
        const groupsList: { label: string; color: string }[] = []
        Object.entries(groups).forEach(([id, a]: [string, any]) => {
            if (isGroupHidden(id)) return
            groupsList.push({ label: a.default ? translateText(`groups.${a.name}`) || a.name : a.name, color: a.color })
        })

        const strings: string[] = []
        sortByName(groupsList, "label").forEach((a) => {
            if (a.label) strings.push(`<span style="color: ${a.color};">${a.label}</span>`)
        })

        return strings.join(`<span style="opacity: 0.4;"> | </span>`)
    }
</script>

<!-- in the "Hope UC Studio" menu on macOS (see menuTemplate.ts) -->
{#if $os.platform !== "darwin"}
    <AppUpdate />
{/if}

<MaterialDropdown label="settings.language" value={$language} options={getLanguageList()} on:change={(e) => setLanguage(e.detail)} flags />
<MaterialToggleSwitch label="settings.use24hClock" checked={$timeFormat === "24"} on:change={(e) => timeFormat.set(e.detail ? "24" : "12")} />
<MaterialToggleSwitch label="settings.disable_labels" checked={$labelsDisabled} defaultValue={false} on:change={(e) => labelsDisabled.set(e.detail)} />
<MaterialToggleSwitch label="settings.full_colors" checked={$fullColors} defaultValue={false} on:change={(e) => fullColors.set(e.detail)} />

{#if getAccess("calendar").global !== "none"}
    <MaterialButton variant="outlined" style="width: 100%;margin-top: 10px;" icon="calendar" on:click={() => openCalendar()}>
        <T id="settings.open_calendar" />
    </MaterialButton>
{/if}

<!-- VOLUNTEER MODE -->

<Title label="service_mode.volunteer_mode" icon="lock" />

<!-- closes the settings, and can be turned off again with "Exit service mode" in the top bar -->
<MaterialToggleSwitch label="service_mode.turn_on" title="service_mode.enter_tip" checked={$serviceMode} on:change={(e) => (e.detail ? enterServiceMode() : null)} />
<MaterialTextInput label="service_mode.pin" title="service_mode.pin_tip" type="password" value={$special.serviceModePin || ""} defaultValue="" on:change={(e) => updateSpecial(e.detail, "serviceModePin")} />
<MaterialToggleSwitch label="service_mode.show_button" title="service_mode.show_button_tip" checked={$special.serviceModeButton !== false} defaultValue={true} on:change={(e) => updateSpecial(e.detail, "serviceModeButton", true)} />

<!-- SLIDES -->

<!-- info.slides -->
<Title label="tools.slide" icon="slide" />

<MaterialPopupButton label={translateText("popup.manage_groups", $dictionary)} name={groupsString} value={groupsString ? "." : ""} popupId="manage_groups" icon="groups" />

<!-- shortcuts: -->
<MaterialToggleSwitch label="settings.next_item_on_last_slide" checked={$special.nextItemOnLastSlide !== false} defaultValue={true} on:change={(e) => updateSpecial(e.detail, "nextItemOnLastSlide", true)} />
<MaterialToggleSwitch label="settings.slide_number_keys" checked={$special.numberKeys} defaultValue={false} on:change={(e) => updateSpecial(e.detail, "numberKeys")} />
<MaterialToggleSwitch label="settings.auto_shortcut_first_letter" checked={$special.autoLetterShortcut} defaultValue={false} on:change={(e) => updateSpecial(e.detail, "autoLetterShortcut")} />

<!-- when disabled: no ./F2 to clear, F5 clears slide timer instead of next slide, no PageUp/PageDown/Home/End for slide navigation -->
<!-- <Checkbox checked={$special.disablePresenterControllerKeys} on:change={(e) => updateSpecial(e.target.checked, "disablePresenterControllerKeys")} /> -->
