<script lang="ts">
    import { activeEdit, activePage, activeProfile, activeProject, activeShow, cloudUsers, drawer, os, profiles, saved, shows } from "../../stores"
    import { getCloudUsers } from "../../utils/cloudSync"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { DEFAULT_DISPLAY_NAME } from "../../utils/SocketHelper"
    import { CLOSED_DRAWER_HEIGHT, toggleMediaBin } from "../drawer/toggleDrawer"
    import { chatMessages, chatOpen, getUnreadCount, toggleChat } from "../chat/chat"
    import Icon from "../helpers/Icon.svelte"
    import { dateToString } from "../helpers/time"
    import TopButton from "../inputs/TopButton.svelte"
    import { settingsDisabled } from "../settings/openSettings"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Clock from "../system/Clock.svelte"
    import MoreMenu from "./MoreMenu.svelte"
    import ScreenToggles from "./ScreenToggles.svelte"
    import ServiceModeBar from "./ServiceModeBar.svelte"
    import { screenThemesHidden, themesMenuOpen } from "../themes/openThemes"
    import ThemesMenu from "../themes/ThemesMenu.svelte"
    import { serviceMode } from "./serviceMode"

    export let isWindows = false

    $: show = $shows[$activeShow?.id || ""]
    $: showProfile = profile?.access.shows || {}
    $: isLocked = show?.locked || showProfile.global === "read" || showProfile[show?.category || ""] === "read"

    // && !$editHistory.length
    $: editDisabled = $activeEdit.id && ($activeEdit.type || "show") !== "show" ? false : $activeShow && ($activeShow?.type || "show") === "show" ? isLocked : $activeShow?.type === "pdf" || !$activeShow?.id

    let moreMenuOpen = false

    $: mediaBinOpen = ($activePage === "show" || $activePage === "edit") && $drawer.height > CLOSED_DRAWER_HEIGHT

    $: unreadCount = getUnreadCount($chatMessages)

    // date shown when hovering the clock
    let now = new Date()

    // disabled tabs

    $: profile = $profiles[$activeProfile || ""]

    $: users = getCloudUsers($cloudUsers)
    function goToUser(user: { [key: string]: any }) {
        if (user.activePage) activePage.set(user.activePage as any)
        if (user.activeProject) activeProject.set(user.activeProject)
        if (user.activeShow) {
            activeShow.set(user.activeShow)

            if (user.activeShow.type === "image" || user.activeShow.type === "video") activeEdit.set({ id: user.activeShow.id, type: "media", items: [] })
            else activeEdit.set({ type: "show", slide: 0, items: [], showId: user.activeShow.id })
        }
    }
</script>

{#if users.length}
    <div class="users" style="{isWindows ? 'top: 25px;' : ''}width: calc(17px + ((22px - 5px) * {users.length}));" data-title={translateText("settings.connections")}>
        {#each users as user, i}
            {@const isSameArea = $activeShow && user.activeShow?.id === $activeShow?.id}
            {@const name = user.displayName || DEFAULT_DISPLAY_NAME}

            <div class="user" class:isSameArea data-title={name} style="background-color: {user.color};transform: translateX(-{5 * i}px);" role="none" on:click={() => goToUser(user)}>
                {#if name === DEFAULT_DISPLAY_NAME}
                    <Icon id="profiles" size={1.2} white />
                {:else}
                    {name.charAt(0)}
                {/if}
            </div>
        {/each}
    </div>
{/if}

<div class="top" class:drag={!isWindows} class:menuOpen={$themesMenuOpen || moreMenuOpen}>
    <!-- {#if !isWindows}
    <div class="dragZone" />
    {/if} -->
    <span style="width: var(--navigation-width);">
        {#if !$saved && $os.platform !== "win32"}
            <div class="unsaved" />
        {/if}
        <!-- logo -->
        <h1 style="align-self: center;width: 100%;padding: 0px 10px;text-align: center;font-size: 1.2em;white-space: nowrap;">Hope UC Studio</h1>
        <!-- <div class="logo">
            <img style="height: 35px;" src="./import-logos/freeshow.webp" alt="FreeShow-logo" draggable={false} />
            <h1 style="color: var(--text);font-size: 1.7em;">FreeShow</h1>
        </div> -->
    </span>
    {#if $serviceMode}
        <ServiceModeBar />
    {:else}
        <span class="pages">
            <TopButton id="show" />
            <TopButton id="edit" disabled={editDisabled} />
            {#if getAccess("scripture").global !== "none"}
                <TopButton id="scripture" />
            {/if}
            {#if !$screenThemesHidden || getAccess("templates").global !== "none"}
                <ThemesMenu />
            {/if}
            {#if getAccess("media").global !== "none"}
                <TopButton id="visuals" />
            {/if}
            <MoreMenu bind:open={moreMenuOpen} />
        </span>
    {/if}
    <span style="min-width: var(--navigation-width);justify-content: flex-end;">
        {#if getAccess("media").global !== "none"}
            <MaterialButton id="media_bin_button" style="border-radius: 0;border-bottom: 2px solid var(--primary);" title="media.toggle_bin" isActive={mediaBinOpen} on:click={toggleMediaBin}>
                <Icon id="media" size={1.3} white={!mediaBinOpen} />
            </MaterialButton>
        {/if}
        <MaterialButton id="chat_button" style="border-radius: 0;border-bottom: 2px solid var(--primary);" title="chat.open" isActive={$chatOpen} on:click={toggleChat}>
            <Icon id="message" size={1.3} white={!$chatOpen} />
            {#if unreadCount}
                <span class="unread">{unreadCount > 99 ? "99+" : unreadCount}</span>
            {/if}
        </MaterialButton>
        <!-- opened from the menu bar on macOS (see menuTemplate.ts), and also the way out of volunteer mode -->
        {#if ($serviceMode || !$settingsDisabled) && $os.platform !== "darwin"}
            <TopButton id="settings" hideLabel />
        {/if}

        <ScreenToggles />
        <div class="clock" data-testid="top_clock" data-title={dateToString(now)} role="none" on:mouseenter={() => (now = new Date())}>
            <Clock style={false} />
        </div>
    </span>
</div>

<style>
    .top {
        position: relative;
        display: flex;
        justify-content: space-between;
        z-index: 30;
        min-height: 40px;
        height: 40px;

        box-shadow: 0 0 4px rgb(0 0 0 / 0.4);

        /* disabled because it's causing unexpected behaviour in Windows 11 */
        /* -webkit-app-region: drag; */
    }
    /* above the show header & floating buttons */
    .top.menuOpen {
        z-index: 4100;
    }
    .top span {
        display: flex;
    }

    .top.drag {
        -webkit-app-region: drag;
    }

    .top.drag :global(button) {
        -webkit-app-region: no-drag;
    }

    .top .unread {
        position: absolute;
        top: 3px;
        inset-inline-end: 2px;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;

        align-items: center;
        justify-content: center;

        font-size: 0.7em;
        font-weight: bold;
        border-radius: 8px;
        background-color: var(--secondary);
        color: var(--secondary-text);
    }

    .clock {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        padding: 0 12px;

        font-size: 0.95em;
        font-weight: bold;
        font-variant-numeric: tabular-nums;
        color: var(--text);
    }

    /* .dragZone {
        position: absolute;

        display: flex;
        justify-content: space-between;
        background-color: var(--primary-darker);
        width: 100%;
        height: 3px;

        z-index: 2;
        -webkit-app-region: drag;
    } */

    .unsaved {
        position: absolute;
        left: 0;
        height: 100%;
        width: 5px;
        background-color: var(--red);
    }

    /* .logo {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0px 10px;
        width: 100%;
        gap: 10px;
    } */

    /* otherwise the buttons to the right would cover "More" */
    @media screen and (max-width: 1400px) {
        .pages > :global(button),
        .pages > :global(div > button) {
            padding: 0.3em 0.7em !important;
        }
    }

    @media screen and (max-width: 580px) {
        .top span:first-child {
            display: none;
        }
    }

    /* USERS */

    .users {
        position: absolute;
        top: 0;
        left: 0;
        height: calc(40px - 4px);

        display: flex;
        align-items: center;
        /* gap: 2px; */
        margin: 2px 0;
        padding: 0 5px;

        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-left: none;
        border-top-right-radius: 5px;
        border-bottom-right-radius: 5px;

        z-index: 31;
    }

    .user {
        width: 22px;
        min-width: 22px;
        height: 22px;

        background-color: var(--secondary);
        color: var(--textInvert);
        border: 1px solid var(--primary-lighter);
        border-radius: 50%;

        font-size: 0.8em;
        font-weight: bold;

        display: flex;
        align-items: center;
        justify-content: center;
    }
    .user:hover {
        filter: brightness(0.9);
    }
    .user.isSameArea {
        box-shadow: 0 0 0 2px var(--secondary);
    }
</style>
