<script lang="ts">
    import { activeShow, focusMode, showsCache, slidesOptions } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"

    // How big the slides are in the middle of the Show page. Same setting as the zoom button.

    const MIN_COLUMNS = 2
    const MAX_COLUMNS = 10

    $: type = $activeShow ? $activeShow.type || "show" : ""
    $: isLessons = type === "show" && $showsCache[$activeShow?.id || ""]?.reference?.type === "lessons"
    // the list & lyrics views always use the full width
    $: hasSizes = type === "pdf" || isLessons || !["list", "lyrics"].includes($slidesOptions.mode)
    // stays for every item in an event, so it doesn't come and go between songs & videos
    $: inEvent = $activeShow?.index !== undefined
    $: visible = hasSizes && ($focusMode || inEvent || type === "show" || type === "pdf")

    // fewer in each row means bigger slides, so bigger is to the right
    const flip = (value: number) => MIN_COLUMNS + MAX_COLUMNS - value

    function setSize(e: Event) {
        const columns = flip(Number((e.target as HTMLInputElement).value))
        slidesOptions.update((a) => ({ ...a, columns }))
    }

    // otherwise the arrow keys would change the size instead of the slide
    const blur = (e: Event) => (e.target as HTMLElement).blur()
</script>

{#if visible}
    <label class="slideSize" data-testid="slide_size" data-title={translateText("slide_size.tip")}>
        <span class="text"><T id="slide_size.label" /></span>
        <Icon id="slide" size={0.7} white />
        <input type="range" min={MIN_COLUMNS} max={MAX_COLUMNS} step="1" value={flip($slidesOptions.columns)} on:input={setSize} on:change={blur} on:pointerup={blur} />
        <Icon id="slide" size={1.2} white />
    </label>
{/if}

<style>
    .slideSize {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-inline-start: auto;
        white-space: nowrap;
    }
    input {
        width: 110px;
        accent-color: var(--secondary);
        cursor: pointer;
    }

    /* the pictures say enough when the label would push it down to a second row */
    @container (max-width: 1040px) {
        .text {
            display: none;
        }
        input {
            width: 80px;
        }
    }
    @container (max-width: 760px) {
        .slideSize {
            gap: 5px;
        }
        input {
            width: 60px;
        }
    }
</style>
