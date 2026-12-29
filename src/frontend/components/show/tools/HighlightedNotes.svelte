<script lang="ts">
    import { afterUpdate, createEventDispatcher } from "svelte"
    import { translateText } from "../../../utils/language"
    import { groups } from "../../../stores"
    import { getGlobalGroup } from "../../helpers/show"
    import { getGroupReplacement, markSlideGaps } from "../textSections"

    export let value: string
    export let placeholder = ""
    export let disabled = false
    export let lines = 4
    export let autofocus = false
    /** true while the text cursor is in the text */
    export let focused = false

    const dispatch = createEventDispatcher()
    let timeout: NodeJS.Timeout | null = null
    let backdropEl: HTMLDivElement
    let textareaEl: HTMLTextAreaElement

    let caretPosition = -1
    function updateCaret() {
        caretPosition = focused && textareaEl ? textareaEl.selectionStart : -1
    }

    function syncScroll() {
        if (backdropEl && textareaEl) {
            backdropEl.scrollTop = textareaEl.scrollTop
            backdropEl.scrollLeft = textareaEl.scrollLeft
        }
    }

    afterUpdate(syncScroll)

    function input() {
        updateCaret()
        syncScroll()
        if (timeout) return
        timeout = setTimeout(() => {
            dispatch("edit", value)
            timeout = null
        }, 100)
    }

    function setFocused(isFocused: boolean) {
        focused = isFocused
        updateCaret()
    }

    function change() {
        syncScroll()
        setTimeout(() => dispatch("change", value))
    }

    /** place a group above the section with the text cursor */
    export function addGroup(name: string) {
        if (!textareaEl || disabled) return

        const scrollTop = textareaEl.scrollTop
        const replacement = getGroupReplacement(value || "", textareaEl.selectionStart, name)
        const addedAtEnd = replacement.caret === (value || "").length + replacement.insert.length

        textareaEl.focus()
        textareaEl.setSelectionRange(replacement.start, replacement.end)
        // the same as typing it, so undo and the change event keep working
        document.execCommand("insertText", false, replacement.insert)
        textareaEl.setSelectionRange(replacement.caret, replacement.caret)

        if (!addedAtEnd) textareaEl.scrollTop = scrollTop
        syncScroll()
    }

    $: highlightedText = getHighlighted(value, $groups, caretPosition)

    // private character, replaced with a line after the text is escaped
    const GAP_MARKER = "\uE000"
    function getHighlighted(val: string, currentGroups: any, caret: number) {
        if (!val) return ""
        let escaped = markSlideGaps(val.replace(/\r\n?/g, "\n"), GAP_MARKER, caret).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

        // Highlight brackets [] and curly braces {} with faded brackets and colored inner text
        escaped = escaped.replace(/(\[|\{)([^\]\}]*)(\]|\})/g, (_match, openSymbol, innerText, closeSymbol) => {
            const groupId = getGlobalGroup(innerText)
            const color = groupId && currentGroups[groupId]?.color
            if (color) {
                return `<span class="bracket-symbol">${openSymbol}</span><span class="bracket-content" style="color: ${color} !important;">${innerText}</span><span class="bracket-symbol">${closeSymbol}</span>`
            }
            return `<span class="bracket-symbol">${openSymbol}</span><span class="bracket-content">${innerText}</span><span class="bracket-symbol">${closeSymbol}</span>`
        })

        escaped = escaped.replaceAll(GAP_MARKER, '<span class="slide-gap"></span>')

        if (escaped.endsWith("\n")) {
            escaped += "\n"
        }
        return escaped
    }
</script>

<svelte:document on:selectionchange={updateCaret} />

<div class="paper">
    <div class="backdrop" bind:this={backdropEl}>
        <div class="highlight-overlay" style={$$props.style || ""}>
            {@html highlightedText}
        </div>
    </div>
    <textarea bind:this={textareaEl} placeholder={placeholder || translateText("empty.text...")} class="edit {$$props.class}" rows={lines} style={$$props.style || ""} bind:value on:input={input} on:change={change} on:paste={() => requestAnimationFrame(syncScroll)} on:keydown on:focus={() => setFocused(true)} on:blur={() => setFocused(false)} on:keyup={syncScroll} on:click={syncScroll} on:scroll={syncScroll} {disabled} {autofocus} />
</div>

<style>
    .paper {
        display: flex;
        flex: 1;
        height: 100%;
        overflow: hidden;
        position: relative;
    }

    .backdrop {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        pointer-events: none;
        overflow-y: auto;
        overflow-x: hidden;
        scrollbar-gutter: stable;
        z-index: 1;
    }

    .backdrop::-webkit-scrollbar-track,
    .backdrop::-webkit-scrollbar-corner,
    .backdrop::-webkit-scrollbar-thumb {
        background: transparent;
    }

    .highlight-overlay {
        position: relative;
        min-height: 100%;
        width: 100%;
        box-sizing: border-box;
        white-space: pre-wrap;
        word-wrap: break-word;
        word-break: break-word;
        color: inherit;
        font-family: inherit;
        font-size: inherit;
        line-height: 1.35;
        letter-spacing: normal;
        padding: 10px;
        margin: 0;
        border: 0;
    }

    .edit {
        position: relative;
        z-index: 2;
        height: 100%;
        width: 100%;
        padding: 10px;
        margin: 0;
        border: 0;
        outline: none;
        color: transparent;
        caret-color: var(--text, white);
        font-size: inherit;
        font-family: inherit;
        line-height: 1.35;
        letter-spacing: normal;
        word-wrap: break-word;
        word-break: break-word;
        white-space: pre-wrap;
        background-color: transparent;
        resize: none;
        box-sizing: border-box;
        overflow-y: auto;
        scrollbar-gutter: stable;
    }

    .edit::selection {
        background-color: color-mix(in srgb, var(--secondary, #3a97f9) 30%, transparent) !important;
    }

    :global(body.unfocused) .edit::selection {
        background-color: rgb(128 128 128 / 0.4) !important;
    }

    textarea::placeholder {
        color: var(--text, white);
        opacity: 0.5;
    }

    textarea:disabled {
        opacity: 0.5;
    }

    /* takes no space, so the text stays aligned with the textarea */
    .highlight-overlay :global(.slide-gap) {
        position: absolute;
        left: 30px;
        right: 30px;
        height: 1px;
        margin-top: 0.67em;
        background-color: var(--text, white);
        opacity: 0.3;
    }

    :global(.bracket-symbol) {
        color: var(--text, white);
        opacity: 0.4;
    }

    :global(.bracket-content) {
        color: var(--secondary, #3a97f9) !important;
        font-weight: normal;
    }
</style>
