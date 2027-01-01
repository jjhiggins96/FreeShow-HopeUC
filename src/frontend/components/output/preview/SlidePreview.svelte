<script lang="ts">
    import { onDestroy } from "svelte"
    import type { OutData } from "../../../../types/Output"
    import { activeEdit, activePage, activePopup, activeProfile, activeShow, media, outLocked, outputs, overlays, popupData, showsCache, styles, templates, visuals } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import Icon from "../../helpers/Icon.svelte"
    import { clone } from "../../helpers/array"
    import { getResolution } from "../../helpers/output"
    import { getLayoutRef, isSlideLocked } from "../../helpers/show"
    import { _show } from "../../helpers/shows"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { getStyleResolution } from "../../slide/getStyleResolution"
    import Output from "../Output.svelte"
    import { isTextbox } from "./quickEdit"
    import { getPreviewOutputId, getStagedOut, goLive, isSameSlide, locateStaged, previewMode, stagedMedia, stagedSlide, stageShowSlide, togglePreviewMode } from "./slidePreview"

    // EDIT: always preview the slide being edited

    $: isEditingShow = $previewMode && $activePage === "edit" && !$activeEdit.id && ($activeEdit.type || "show") === "show"
    $: editShowId = $activeShow?.id || $activeEdit.showId || ""
    $: editSlide = isEditingShow && $showsCache[editShowId] ? getEditSlide(editShowId, $activeEdit.slide) : null
    function getEditSlide(showId: string, index: number | null | undefined) {
        const slideId = getLayoutRef(showId)[index ?? -1]?.id
        if (!slideId) return null
        return { showId, layout: $showsCache[showId].settings.activeLayout, index: index!, slideId }
    }

    let previousEditKey = ""
    $: editKey = editSlide ? JSON.stringify(editSlide) : ""
    $: if (editKey !== previousEditKey || (editKey && !$stagedSlide && !$stagedMedia)) {
        previousEditKey = editKey
        if (editSlide) stageShowSlide(editSlide.showId, editSlide.layout, editSlide.index)
    }

    // PREVIEW CONTENT

    let outputId = ""
    let previewOut: OutData | null = null
    let refresh = 0
    let previousContent = ""

    let updateId = 0
    let timeout: NodeJS.Timeout | null = null
    $: queueUpdate($stagedSlide, $stagedMedia, $showsCache, $outputs, $overlays, $media, $templates, $visuals)
    function queueUpdate(..._updaters: any[]) {
        if (timeout) clearTimeout(timeout)
        timeout = setTimeout(update, 50)
    }
    onDestroy(() => {
        updateId++
        if (timeout) clearTimeout(timeout)
    })

    async function update() {
        const currentId = ++updateId
        const staged = $stagedSlide ? locateStaged($stagedSlide) : null
        // slide has been moved or deleted
        if (staged !== $stagedSlide) {
            stagedSlide.set(staged)
            return
        }

        outputId = getPreviewOutputId(staged)
        if ($stagedMedia) {
            previewOut = $stagedMedia.getOut(clone($outputs[outputId]?.out || {}), outputId)
            return
        }
        if (!staged) {
            previewOut = null
            return
        }

        const out = await getStagedOut(staged, outputId)
        if (currentId !== updateId) return

        // output content does not update by itself when a slide is edited
        const slide = staged.slideId ? _show(staged.slide.id).slides([staged.slideId]).get()?.[0] : null
        const content = JSON.stringify([staged.slide, slide, out.overlays?.map((id) => $overlays[id])])
        if (content !== previousContent) refresh++
        previousContent = content

        // all the words have to be seen while editing
        previewOut = { ...out, refresh, showWords: $activePage === "edit" }
    }

    // QUICK EDIT (scripture can't be edited)

    $: canEdit = canQuickEdit($stagedSlide?.slide.id, $stagedSlide?.slideId, $showsCache, $activeProfile)
    function canQuickEdit(showId: string | undefined, slideId: string | undefined, ..._updaters: any[]) {
        const show = showId && slideId ? $showsCache[showId] : null
        if (!show || show.locked || isSlideLocked(showId!, slideId!)) return false

        const profile = getAccess("shows")
        if (profile.global === "read" || profile[show.category || ""] === "read") return false

        return !!show.slides?.[slideId!]?.items?.some(isTextbox)
    }

    function quickEdit() {
        if (!canEdit || !$stagedSlide) return
        popupData.set({ showId: $stagedSlide.slide.id, slideId: $stagedSlide.slideId })
        activePopup.set("quick_edit_slide")
    }

    $: resolution = getResolution(null, [$outputs, $styles], false, outputId, previewOut?.scene?.style)
    $: isUpdate = isSameSlide($stagedSlide?.slide, $outputs[outputId]?.out?.slide)

    $: staged = $stagedSlide || $stagedMedia
    $: canGoLive = !!staged && !$outLocked
    // the edit page always has a slide in the preview, so a pulse would never stop there
    $: isReady = canGoLive && !!previewOut && (!editSlide || !!$stagedMedia)
</script>

<div class="slidePreview" class:enabled={$previewMode || $stagedMedia}>
    <MaterialButton style="width: 100%;padding: 6px 10px;justify-content: space-between;border-radius: 0;" title="slide_preview.toggle_tip" on:click={togglePreviewMode}>
        <span class="label"><Icon id="eye" size={1.1} white={!$previewMode} /><T id="slide_preview.preview_first" /></span>
        <span class="switch" class:on={$previewMode}><T id={$previewMode ? "slide_preview.on" : "slide_preview.off"} /></span>
    </MaterialButton>

    {#if $previewMode || $stagedMedia}
        <div class="screen" class:canEdit class:ready={isReady} data-testid="slide_preview" role="none" on:dblclick={quickEdit} style="aspect-ratio: {resolution.width}/{resolution.height};">
            {#if staged && previewOut}
                {#key outputId}
                    <Output {outputId} style={getStyleResolution(resolution, resolution.width, resolution.height, "fit")} outOverride={previewOut} mirror />
                {/key}

                <div class="tools" role="none" on:dblclick|stopPropagation>
                    {#if canEdit}
                        <MaterialButton icon="edit" style="padding: 6px;background-color: rgb(0 0 0 / 0.6);" title="slide_preview.quick_edit_tip" on:click={quickEdit} />
                    {/if}
                    {#if !editSlide || $stagedMedia}
                        <MaterialButton icon="close" style="padding: 6px;background-color: rgb(0 0 0 / 0.6);" title="slide_preview.discard" on:click={() => (stagedSlide.set(null), stagedMedia.set(null))} />
                    {/if}
                </div>
            {:else}
                <p class="empty"><T id="slide_preview.empty" /></p>
            {/if}
        </div>

        <button class="goLive" class:ready={isReady} data-testid="slide_preview_go_live" disabled={!canGoLive} on:click={goLive}>
            <T id={isUpdate ? "slide_preview.update_live" : "slide_preview.go_live"} />
        </button>

        <p class="liveLabel"><span class="dot" /><T id="slide_preview.live" /></p>
    {/if}
</div>

<style>
    .slidePreview {
        display: flex;
        flex-direction: column;
        background-color: var(--primary-darker);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .slidePreview.enabled {
        border-bottom: none;
    }

    .label {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .switch {
        padding: 1px 8px;
        border-radius: 10px;
        border: 1px solid var(--primary-lighter);
        font-size: 0.8em;
        font-weight: bold;
        opacity: 0.7;
    }
    .switch.on {
        background-color: var(--preview-green);
        border-color: var(--preview-green);
        color: white;
        opacity: 1;
    }

    .slidePreview {
        --preview-green: #1e8a3c;
    }

    .screen {
        position: relative;
        width: 100%;
        background-color: black;
        outline: 2px solid var(--preview-green);
        outline-offset: -2px;
        overflow: hidden;
    }
    .screen :global(.main) {
        width: 100%;
        pointer-events: none;
    }
    /* keep the outline visible above the content */
    .screen::after {
        content: "";
        position: absolute;
        inset: 0;
        border: 2px solid var(--preview-green);
        pointer-events: none;
        z-index: 2;
    }

    /* soft pulse when "Go live" is ready to be pressed */
    .screen.ready::before {
        content: "";
        position: absolute;
        inset: 0;
        border: 3px solid #35c463;
        box-shadow: inset 0 0 8px 1px rgb(53 196 99 / 0.5);
        opacity: 0;
        pointer-events: none;
        z-index: 3;
        animation: readyPulse 1.2s ease-in-out infinite alternate;
    }
    @keyframes readyPulse {
        to {
            opacity: 1;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .screen.ready::before {
            animation: none;
            box-shadow: none;
            opacity: 1;
        }
    }

    .screen.canEdit {
        cursor: pointer;
    }

    .tools {
        display: flex;
        gap: 4px;
        position: absolute;
        top: 6px;
        inset-inline-end: 6px;
        z-index: 3;
    }

    .empty {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 10px;
        text-align: center;
        white-space: normal;
        color: white;
    }

    .goLive {
        width: 100%;
        min-height: 44px;
        border: none;
        background-color: var(--preview-green);
        color: white;
        font-family: inherit;
        font-size: 1.2em;
        font-weight: bold;
        letter-spacing: 1px;
        cursor: pointer;
    }
    /* pulses in time with the preview */
    .goLive.ready {
        position: relative;
        isolation: isolate;
    }
    .goLive.ready::before {
        content: "";
        position: absolute;
        inset: 0;
        background-color: #2cab50;
        opacity: 0;
        pointer-events: none;
        z-index: -1;
        animation: readyPulse 1.2s ease-in-out infinite alternate;
    }
    @media (prefers-reduced-motion: reduce) {
        .goLive.ready::before {
            animation: none;
        }
    }
    .goLive:hover:not(:disabled) {
        filter: brightness(1.15);
    }
    .goLive:disabled {
        opacity: 0.35;
        cursor: not-allowed;
    }

    .liveLabel {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        font-size: 0.8em;
        font-weight: bold;
    }
    .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #e02020;
    }
</style>
