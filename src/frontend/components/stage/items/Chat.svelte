<script lang="ts">
    import type { StageItem } from "../../../../types/Stage"
    import { currentWindow } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { chatMessages } from "../../chat/chat"
    import Icon from "../../helpers/Icon.svelte"
    import Textbox from "../../slide/Textbox.svelte"
    import { stageItemToItem } from "../stage"

    // The stage message on a screen connected to this computer: the last message typed in the main window, as normal text.
    // Messages from the stage are only for the operator.
    // The browser version is in server/stage/items/Chat.svelte

    export let item: StageItem
    export let id: string
    export let fontSize = 100
    export let isAutoSized = true
    /** show what this item is while there is no message */
    export let showPlaceholder = false

    $: message = $chatMessages.filter((msg) => msg.direction === "outgoing").at(-1)
    $: textItem = { ...item, type: "text", textFit: item.textFit || "growToFit", lines: [{ align: item.alignX ? `text-align: ${item.alignX};` : "", text: [{ style: "", value: message?.text || "" }] }] } as StageItem
</script>

{#if message}
    <div class="message" data-testid="stage_chat">
        <Textbox item={stageItemToItem(textItem)} stageItem={textItem} ref={{ type: "stage", id }} {fontSize} stageAutoSize={isAutoSized} isStage />
    </div>
{:else if showPlaceholder && !$currentWindow}
    <div class="placeholder">
        <Icon id="message" size={2.2} white />
        <span>{translateText("chat.chat")}</span>
    </div>
{/if}

<style>
    .message {
        width: 100%;
        height: 100%;
    }

    .placeholder {
        width: 100%;
        height: 100%;

        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;

        font-size: 40px;
        text-shadow: none;
        opacity: 0.7;
    }
</style>
