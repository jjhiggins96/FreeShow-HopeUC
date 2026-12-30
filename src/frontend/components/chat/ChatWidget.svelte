<script lang="ts">
    import { fade, fly } from "svelte/transition"
    import { activePage, ai, focusMode, resized } from "../../stores"
    import { DEFAULT_WIDTH } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { chatMessages, chatOpen, chatToast, clearChat, getUnreadCount, respondToChatMessage, sendOutgoingChatMessage, toggleChat } from "./chat"
    import Icon from "../helpers/Icon.svelte"
    import { serviceMode } from "../main/serviceMode"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Center from "../system/Center.svelte"
    import ChatView from "./ChatView.svelte"

    $: unreadCount = getUnreadCount($chatMessages)
    $: hasMessages = $chatMessages.length > 0
    // the chat is opened from the top bar, the bubble is only used when that's hidden (see MainLayout.svelte)
    $: showBubble = hasMessages && $focusMode && !$serviceMode && $activePage !== "scripture"
    // beside the right column, so the preview and the clear buttons are never covered
    $: position = `right: ${($resized.rightPanel ?? DEFAULT_WIDTH) + 10}px;`
    $: aiOffset = Boolean($ai.enabled)

    $: sharedMessages = $chatMessages.map((msg) => ({
        id: msg.id,
        text: msg.text,
        isOutgoing: msg.direction === "outgoing",
        sender: msg.sender,
        timestamp: msg.timestamp,
        raw: msg
    }))
</script>

<svelte:window on:keydown={(e) => $chatOpen && e.key === "Escape" && toggleChat()} />

<!-- incoming message -->
{#if !$chatOpen && $chatToast}
    <div class="chat-toast" style={position} transition:fly={{ y: -30, duration: 200 }} on:click={toggleChat} role="button" tabindex="0" on:keydown={(e) => e.key === "Enter" && toggleChat()}>
        <div class="toast-content">
            <div class="toast-body">
                <span class="sender">{$chatToast.sender}:</span>
                <span class="toast-text">{$chatToast.text}</span>
            </div>
            {#if $chatToast.options?.length && !$chatToast.response}
                <div class="toast-options" on:click|stopPropagation role="presentation">
                    {#each $chatToast.options as opt}
                        <MaterialButton variant="outlined" style="padding: 4px 12px;border-radius: 999px;" on:click={() => $chatToast && respondToChatMessage($chatToast.id, opt)}>
                            {opt}
                        </MaterialButton>
                    {/each}
                </div>
            {/if}
        </div>
    </div>
{/if}

{#if $chatOpen || showBubble}
    <div class="chat-widget {$chatOpen ? 'is-open' : 'is-closed'}" class:ai-offset={aiOffset} style={$chatOpen ? position : ""} data-testid="chat">
        {#if !$chatOpen}
            <button class="chat-fab" on:click={toggleChat} data-title={translateText("main.open: <b>chat.chat</b>")}>
                <Icon id="message" size={1.35} white />
                {#if unreadCount > 0}
                    <span class="badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
                {/if}
            </button>
        {:else}
            <div class="modal-view" transition:fade={{ duration: 100 }}>
                <div class="card-header">
                    <div class="header-title">
                        <Icon id="message" size={1} white />
                        <span>{translateText("chat.chat")}</span>
                        <!-- {#if $chatMessages.length}<span class="count">{$chatMessages.length}</span>{/if} -->
                    </div>

                    <div class="header-actions">
                        {#if hasMessages}
                            <MaterialButton icon="delete" iconSize={1.1} title="chat.clear" style="padding: 8px;" on:click={clearChat} />
                        {/if}
                        <MaterialButton class="popup-close" icon="close" iconSize={1.2} title="actions.close" style="padding: 8px;" on:click={toggleChat} />
                    </div>
                </div>

                <ChatView messages={sharedMessages} autoFocus on:send={(e) => sendOutgoingChatMessage(e.detail)}>
                    <Center slot="empty" faded>
                        <!-- <p class="empty-text">No messages yet.</p> -->
                    </Center>

                    <svelte:fragment slot="message-extra" let:msg>
                        {#if msg.raw?.options?.length}
                            <div class="options-row">
                                {#each msg.raw.options as opt}
                                    {@const isSelected = msg.raw.response?.value === opt}
                                    <MaterialButton variant={isSelected ? "contained" : "outlined"} isActive={isSelected} disabled={!!msg.raw.response && !isSelected} style="padding: 5px 12px;pointer-events: {msg.raw.response ? 'none' : 'auto'};" on:click={() => respondToChatMessage(msg.id, opt)}>
                                        {opt}
                                    </MaterialButton>
                                {/each}
                            </div>
                        {/if}
                    </svelte:fragment>
                </ChatView>
            </div>
        {/if}
    </div>
{/if}

<style>
    .chat-widget {
        position: fixed;
        z-index: 5000;
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        box-shadow: 0 8px 28px rgb(0 0 0 / 0.45);
        overflow: hidden;
    }

    .chat-widget.is-closed {
        bottom: 45px;
        right: 45px;
        width: 62px;
        height: 62px;
        border-radius: 50%;
        transform: translate(0, 0);
        overflow: visible;
    }

    .chat-widget.is-closed.ai-offset {
        right: 120px;
    }

    .chat-widget.is-open {
        top: 50px;
        width: 360px;
        height: 460px;
        max-width: 90vw;
        max-height: 75vh;
        border-radius: 16px;
        transform: translate(0, 0);
    }

    .chat-fab {
        position: relative;
        width: 100%;
        height: 100%;
        border-radius: 50%;
        border: none;
        background: transparent;
        color: var(--text);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: transform 0.12s ease;
    }

    .chat-fab:hover {
        transform: scale(1.06);
    }

    .badge {
        position: absolute;
        top: -2px;
        right: -2px;
        min-width: 20px;
        height: 20px;
        padding: 0 5px;
        border-radius: 999px;
        background-color: var(--secondary);
        color: var(--secondary-text, #fff);
        font-size: 0.75em;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .chat-toast {
        position: fixed;
        top: 50px;
        z-index: 4998;
        max-width: 60vw;
        background-color: var(--primary-darker);
        color: var(--text);
        border: 1.5px solid var(--secondary);
        border-radius: 50px;
        cursor: pointer;
        filter: drop-shadow(0 8px 25px rgba(0, 0, 0, 0.5));
    }

    .toast-content {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
    }

    .toast-body {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow: hidden;
    }

    .toast-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .toast-options {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
    }

    .modal-view {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    .card-header {
        padding: 5px 10px 5px 15px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid var(--primary-lighter);
        background-color: var(--primary-darkest);
    }

    .header-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
        font-size: 0.95em;
    }

    /* .count {
        font-size: 0.78em;
        opacity: 0.7;
        background-color: var(--primary);
        padding: 1px 6px;
        border-radius: 999px;
    } */

    .header-actions {
        display: flex;
        align-items: center;
        gap: 2px;
    }

    .sender {
        font-weight: 600;
    }

    .options-row {
        display: flex;
        flex-wrap: wrap;
        gap: 3px;
        margin-top: 5px;
    }
</style>
