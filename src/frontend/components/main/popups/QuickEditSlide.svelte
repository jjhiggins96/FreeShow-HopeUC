<script lang="ts">
    import { onMount } from "svelte"
    import type { Item } from "../../../../types/Show"
    import { activePopup, outLocked, outputs, popupData, refreshEditSlide } from "../../../stores"
    import { wait } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import { clone } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { _show } from "../../helpers/shows"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { isTextbox, linesToPlainText, updateLinesText } from "../../output/preview/quickEdit"
    import { getPreviewOutputId, goLive, isSameSlide, stagedSlide } from "../../output/preview/slidePreview"

    // Edit the text of the slide in the preview (preview mode)

    const showId: string = $popupData.showId || ""
    const slideId: string = $popupData.slideId || ""

    const getItems = (): Item[] => _show(showId).slides([slideId]).get()?.[0]?.items || []
    const getTop = (item: Item) => parseFloat(item.style?.match(/(?:^|[;\s])top:\s*(-?[\d.]+)/)?.[1] || "0")
    const textboxes = getItems()
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => isTextbox(item))
        .map(({ item, index }) => ({ index, original: linesToPlainText(item.lines), text: linesToPlainText(item.lines), top: getTop(item) }))
        // same order as they are read on the slide
        .sort((a, b) => a.top - b.top)

    let elem: HTMLElement | undefined
    onMount(() => {
        const textarea = elem?.querySelector("textarea")
        if (!textarea) return
        textarea.focus()
        textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    })

    $: isUpdate = isSameSlide($stagedSlide?.slide, $outputs[getPreviewOutputId($stagedSlide)]?.out?.slide)

    function save() {
        const items = getItems()
        textboxes.forEach(({ index, original, text }) => {
            if (text === original || !isTextbox(items[index])) return

            const lines = updateLinesText(clone(items[index].lines), text)
            history({ id: "SHOW_ITEMS", newData: { key: "lines", data: [lines], slides: [slideId], items: [index], showId }, location: { page: "none", override: `quick_edit_${slideId}_${index}_${Date.now()}` } })
        })

        refreshEditSlide.set(true)
        activePopup.set(null)
    }

    async function saveAndGoLive() {
        save()
        // the output window needs the new text before the slide is updated
        await wait(100)
        goLive()
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Enter" || (!e.ctrlKey && !e.metaKey)) return
        e.preventDefault()
        e.stopPropagation()
        save()
    }
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="quickEditSlide" bind:this={elem} on:keydown={keydown}>
    {#each textboxes as textbox, i}
        <label>
            {#if textboxes.length > 1}
                <span>{translateText("slide_preview.textbox")} {i + 1}</span>
            {/if}
            <textarea class="edit" rows={Math.min(10, Math.max(textboxes.length > 1 ? 2 : 5, textbox.original.split("\n").length + 1))} bind:value={textbox.text} />
        </label>
    {/each}

    <div class="buttons">
        <MaterialButton variant="outlined" icon="check" title="slide_preview.save_tip" style="flex: 1;" on:click={save}>
            <T id="slide_preview.save" />
        </MaterialButton>
        <button class="live" data-testid="quick_edit_go_live" disabled={$outLocked} on:click={saveAndGoLive}>
            <T id={isUpdate ? "slide_preview.save_update_live" : "slide_preview.save_go_live"} />
        </button>
    </div>
</div>

<style>
    .quickEditSlide {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: min(600px, 80vw);
    }

    label {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    label span {
        font-size: 0.8em;
        opacity: 0.7;
    }

    textarea {
        width: 100%;
        padding: 12px;
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        background-color: var(--primary-darkest);
        color: var(--text);
        font-family: inherit;
        font-size: 1.1em;
        line-height: 1.4;
        text-align: center;
        resize: vertical;
    }
    textarea:focus {
        outline: 2px solid #1e8a3c;
        outline-offset: -1px;
    }

    .buttons {
        display: flex;
        gap: 10px;
    }

    .live {
        flex: 1;
        min-height: 44px;
        border: none;
        border-radius: 4px;
        background-color: #1e8a3c;
        color: white;
        font-family: inherit;
        font-size: 1em;
        font-weight: bold;
        cursor: pointer;
    }
    .live:hover:not(:disabled) {
        filter: brightness(1.15);
    }
    .live:disabled {
        opacity: 0.35;
        cursor: not-allowed;
    }
</style>
