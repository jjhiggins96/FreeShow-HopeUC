<script lang="ts">
    import { currentWindow } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { chatMessages } from "../../chat/chat"
    import Icon from "../../helpers/Icon.svelte"

    // The stage chat on a screen connected to this computer. It can only be read, messages are typed in the main window.
    // The browser version is in server/stage/items/Chat.svelte

    /** show what this item is while there are no messages */
    export let showPlaceholder = false

    // more than this will never fit
    const MAX_MESSAGES = 20

    $: messages = $chatMessages.slice(-MAX_MESSAGES)

    function formatTime(timestamp: number) {
        return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    }
</script>

{#if messages.length}
    <!-- the newest message is always at the bottom, and the oldest ones are cut off at the top -->
    <div class="chat" data-testid="stage_chat">
        {#each messages as msg (msg.id)}
            <div class="message" class:fromStage={msg.direction === "incoming"}>
                <div class="meta">{msg.sender} {formatTime(msg.timestamp)}</div>
                <div class="text">{msg.text}</div>
            </div>
        {/each}
    </div>
{:else if showPlaceholder && !$currentWindow}
    <div class="placeholder">
        <Icon id="message" size={2.2} white />
        <span>{translateText("chat.chat")}</span>
    </div>
{/if}

<style>
    .chat {
        width: 100%;
        height: 100%;
        overflow: hidden;

        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        gap: 16px;

        /* pixels on the stage layout, which is normally 1920x1080 */
        font-size: 56px;
        line-height: 1.2;
        text-align: start;
        text-shadow: none;
    }

    .message {
        flex-shrink: 0;
        align-self: flex-start;
        max-width: 90%;
        box-sizing: border-box;
        padding: 12px 24px;

        color: white;
        background-color: rgb(255 255 255 / 0.15);
        border-radius: 20px;
    }
    .message.fromStage {
        align-self: flex-end;
        background-color: rgb(255 255 255 / 0.05);
        border: 2px solid rgb(255 255 255 / 0.3);
    }

    .meta {
        font-size: 0.45em;
        opacity: 0.7;
    }

    .text {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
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
