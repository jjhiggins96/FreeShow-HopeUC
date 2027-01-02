<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { TopViews } from "../../../types/Tabs"
    import { activeEdit, activePage, activeShow, dictionary, editHistory, labelsDisabled, settingsWindow, shows, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "./MaterialButton.svelte"

    export let id: TopViews
    export let red = false
    export let disabled = false
    /** opens a menu instead of a page */
    export let isActive: null | boolean = null
    // the settings open in a window over the current page
    $: active = isActive ?? (id === "settings" ? !!$settingsWindow : $activePage === id && !(id === "edit" && isOtherEditor))
    // opened from the "More" menu
    $: isOtherEditor = $activeEdit.type === "template" || $activeEdit.type === "overlay"
    export let hideLabel: null | boolean = null
    $: label = hideLabel === null ? !$labelsDisabled : !hideLabel

    const keys = { show: 1, edit: 2, stage: 3, settings: 4, scripture: 5, themes: 6, visuals: 7 }

    const dispatch = createEventDispatcher()
    function openPage() {
        if (isActive !== null) {
            dispatch("click")
            return
        }

        if (id === "settings" && $settingsWindow) {
            settingsWindow.set(null)
            return
        }

        activePage.set(id)

        if (id === "edit") openActiveShow()
    }

    function openActiveShow() {
        let showIsActive = $activeShow && ($activeShow.type || "show") === "show"
        let noEditSlide = $activeEdit.slide === null || $activeEdit.slide === undefined
        if (showIsActive && (!$activeEdit.id || (isOtherEditor && !$shows[$activeShow?.id || ""]?.locked))) openEdit()
        else if (showIsActive && noEditSlide) updateEditItem()
        else if (showIsActive && $activeEdit.showId && $activeEdit.showId !== $activeShow?.id) openEdit()

        function updateEditItem() {
            return // more annoying than helpful
            // set to show if: media has been opened AND show has not been opened AND it's not locked
            if ($activeEdit.id && (!$editHistory.find((a) => $activeEdit.id === a.edit?.id) || $editHistory.find((a) => $activeShow?.id === a.show?.id))) return
            if ($shows[$activeShow?.id || ""]?.locked) return

            openEdit()
        }

        function openEdit() {
            activeEdit.set({ slide: $activeEdit.slide || 0, items: [], showId: $activeShow?.id })
        }
    }
</script>

<!-- border-top-left-radius: 12px;border-top-right-radius: 12px; -->
<MaterialButton style="border-radius: 0;border-bottom: 2px solid var(--primary);{label ? 'padding: 0.3em 1.2em;' : ''}" title={translateText(`menu._title_${id}${$special.numberKeys ? "" : ` [${keys[id]}]`}`, $dictionary)} isActive={active} {disabled} on:click={openPage} {red}>
    <Icon id={id === "themes" ? "theme" : id} size={1.5} white={active} />
    {#if label}<span><T id="menu.{id}" /></span>{/if}
</MaterialButton>

<style>
    /* span {
        font-weight: 700;
    } */

    /* the icons are enough when there is little space */
    @media screen and (max-width: 1140px) {
        span {
            display: none;
        }
    }
</style>
