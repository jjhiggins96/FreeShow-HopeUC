<script lang="ts">
    import AiFloating from "./ai/components/floating/AiFloating.svelte"
    import { customActionActivation } from "./components/actions/actions"
    import Navigation from "./components/edit/Navigation.svelte"
    import DrawerInfo from "./components/drawer/info/Info.svelte"
    import DrawerNavigation from "./components/drawer/Navigation.svelte"
    import LazyLoad from "./components/helpers/LazyLoad.svelte"
    import { initMediaBin } from "./components/drawer/media/mediaBin"
    import ChatWidget from "./components/chat/ChatWidget.svelte"
    import ProfileChangerMenu from "./components/main/ProfileChangerMenu.svelte"
    import ServiceClearAll from "./components/main/ServiceClearAll.svelte"
    import { initServiceMode, serviceMode } from "./components/main/serviceMode"
    import Top from "./components/main/Top.svelte"
    import { initMenuBar } from "./components/menuBar/menuBar"
    import Preview from "./components/output/preview/Preview.svelte"
    import SettingsTabs from "./components/settings/SettingsTabs.svelte"
    import { isOpenedOnStartup } from "./components/show/lastEvent"
    import Projects from "./components/show/Projects.svelte"
    import Show from "./components/show/Show.svelte"
    import ShowTools from "./components/show/ShowTools.svelte"
    import StageLayouts from "./components/stage/StageLayouts.svelte"
    import Resizeable from "./components/system/Resizeable.svelte"
    import { editingScreenTheme } from "./components/themes/openThemes"
    import ThemesNavigation from "./components/themes/ThemesNavigation.svelte"
    import Timeline from "./components/timeline/Timeline.svelte"
    import { activeDrawerTab, activeEdit, activePage, activeProfile, activeProject, activeShow, activeStage, ai, calendarOpen, currentWindow, drawer, editMode, focusMode, loaded, openScripture, os, projectView, resized, showChangeProfileMenu, showsCache, special } from "./stores"
    import { DEFAULT_WIDTH } from "./utils/common"

    initServiceMode()
    if (!$currentWindow) initMenuBar()
    if (!$currentWindow) initMediaBin()

    $: page = $activePage
    // the drawing page is hidden (components/draw)
    $: if ($activePage === "draw") activePage.set("show")
    $: isWindows = !$currentWindow && $os.platform === "win32"

    // keep changing verses with the arrow keys/actions when leaving the Bibles page
    let scriptureUsed = false
    $: if ($openScripture || page === "scripture") scriptureUsed = true

    $: drawerOpen = $loaded && (page === "show" || page === "edit") && $drawer.height > 40

    let previousId = ""
    $: if ($activeShow?.id !== previousId) showOpened()
    function showOpened() {
        if (!$activeShow?.id || $activeShow?.type !== "show") return

        if (isOpenedOnStartup($activeShow.id)) {
            previousId = $activeShow.id
            return
        }

        // allow show to actually open before triggering
        setTimeout(() => customActionActivation("show_opened"), 50)
        previousId = $activeShow?.id
    }
</script>

<div class="column">
    {#if !$focusMode || $serviceMode || page === "scripture"}
        <Top {isWindows} />
    {/if}
    <div class="row">
        <div class="main">
            <div class="row">
                <Resizeable id="leftPanel">
                    <div class="left">
                        {#if page === "show"}
                            {#key $activeProfile}
                                <Projects />
                            {/key}
                        {:else if page === "edit"}
                            <Navigation />
                        {:else if page === "stage"}
                            <StageLayouts />
                        {:else if page === "scripture"}
                            <DrawerNavigation id="scripture" />
                        {:else if page === "themes"}
                            <ThemesNavigation />
                        {:else if page === "settings"}
                            <SettingsTabs />
                        {/if}
                    </div>
                </Resizeable>

                <div class="center">
                    {#if page === "show"}
                        {#if $focusMode}
                            <LazyLoad component={() => import("./components/show/focus/FocusMode.svelte")} show={$focusMode} />
                        {:else}
                            <Show />
                        {/if}
                    {:else if page === "edit"}
                        <LazyLoad component={() => import("./components/edit/Editor.svelte")} show={page === "edit"} />
                    {:else if page === "settings"}
                        {#if $calendarOpen}
                            <LazyLoad component={() => import("./components/settings/SettingsCalendar.svelte")} show={$calendarOpen} />
                        {:else}
                            <LazyLoad component={() => import("./components/settings/Settings.svelte")} show={page === "settings"} />
                        {/if}
                    {:else if page === "scripture"}
                        <LazyLoad component={() => import("./components/drawer/bible/BiblesPage.svelte")} show={page === "scripture"} />
                    {:else if page === "themes"}
                        <LazyLoad component={() => import("./components/themes/ThemesPage.svelte")} show={page === "themes"} />
                    {:else if page === "stage"}
                        <LazyLoad component={() => import("./components/stage/StageLayout.svelte")} show={page === "stage"} />
                    {/if}
                </div>
            </div>

            {#if page === "show" && $special.projectTimelineActive && $activeProject && !$projectView}
                <Resizeable id="project_timeline" side="bottom" maxWidth={DEFAULT_WIDTH} minWidth={40}>
                    {#key $activeProject}
                        <Timeline type="project" isClosed={$resized.project_timeline <= 40} />
                    {/key}
                </Resizeable>
            {/if}

            {#if $loaded && (page === "show" || page === "edit")}
                <LazyLoad component={() => import("./components/drawer/Drawer.svelte")} show={$loaded && (page === "show" || page === "edit")} />
            {/if}
        </div>

        <Resizeable id="rightPanel" let:width side="right">
            <div class="right">
                <div class="right" class:row={width > DEFAULT_WIDTH * 1.8}>
                    {#if $serviceMode}
                        <ServiceClearAll />
                    {/if}
                    <Preview />
                    {#if page === "show"}
                        {#if $activeShow && ($activeShow.type === "show" || $activeShow.type === undefined) && !$focusMode && !$serviceMode}
                            <ShowTools />
                        {/if}
                    {:else if page === "edit"}
                        {#if $activeEdit.type === "media" || $activeEdit.type === "camera"}
                            <LazyLoad component={() => import("./components/edit/MediaTools.svelte")} show={$activeEdit.type === "media" || $activeEdit.type === "camera"} />
                        {:else if $activeEdit.type === "audio"}
                            <LazyLoad component={() => import("./components/edit/AudioTools.svelte")} show={$activeEdit.type === "audio"} />
                        {:else if $activeEdit.type === "effect"}
                            <LazyLoad component={() => import("./components/edit/EffectTools.svelte")} show={$activeEdit.type === "effect"} />
                        {:else if $activeEdit.type === "scene"}
                            <LazyLoad component={() => import("./components/edit/SceneTools.svelte")} show={$activeEdit.type === "scene"} />
                        {:else if $activeEdit.type === "overlay" || $activeEdit.type === "template" || $showsCache[$activeShow?.id || ""]}
                            {#if $focusMode || (($activeEdit.type || "show") === "show" && $editMode !== "default")}
                                <!-- show nothing -->
                            {:else}
                                <LazyLoad component={() => import("./components/edit/EditTools.svelte")} show={!$focusMode} />
                            {/if}
                        {/if}
                    {:else if page === "scripture"}
                        <div class="drawerInfo border">
                            <DrawerInfo id="scripture" />
                        </div>
                    {:else if page === "themes" && !$editingScreenTheme}
                        <div class="drawerInfo border">
                            <DrawerInfo id="templates" />
                        </div>
                    {:else if page === "stage" && $activeStage.id}
                        <LazyLoad component={() => import("./components/stage/StageTools.svelte")} show={page === "stage" && !!$activeStage.id} />
                    {:else if page === "settings" && $calendarOpen}
                        <div class="drawerInfo border">
                            <DrawerInfo id="calendar" />
                        </div>
                    {:else if page === "settings"}
                        <LazyLoad component={() => import("./components/settings/SettingsTools.svelte")} show={page === "settings"} />
                    {/if}
                </div>
                {#if drawerOpen}
                    <!-- info about the selected drawer item (closes with the drawer) -->
                    <div class="bottomInfo border" class:wide={width > DEFAULT_WIDTH * 1.8} style="height: {$drawer.height - 40}px;">
                        <DrawerInfo id={$activeDrawerTab} />
                    </div>
                {/if}
            </div>
        </Resizeable>
    </div>

    {#if scriptureUsed && page !== "scripture"}
        <LazyLoad component={() => import("./components/drawer/bible/BackgroundScripture.svelte")} show={scriptureUsed} />
    {/if}

    {#if $showChangeProfileMenu && $activeProfile !== null}
        <ProfileChangerMenu />
    {/if}

    <ChatWidget />
    {#if $ai.enabled}
        <AiFloating />
    {/if}
</div>

<style>
    .column,
    .row {
        display: flex;
        justify-content: space-between;
        /* background: var(--primary-darker); */
    }

    .column {
        flex-direction: column;
        height: 100%;
    }

    .row {
        flex: 1;
        overflow: hidden;
    }

    /* everything beside the right column */
    .main {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
    }

    .center {
        position: relative;

        flex: 1;
        background-color: var(--primary-darker);
        overflow: auto;

        scroll-behavior: smooth;
    }

    .left,
    .right {
        position: relative;

        display: flex;
        flex-direction: column;
        flex: 1;
        justify-content: space-between;
        overflow: hidden;
    }
    .right .right {
        min-height: 0;
    }
    .bottomInfo {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        max-height: 40%;
    }
    .bottomInfo.wide :global(.scroll.split) {
        flex-direction: row-reverse;
    }
    .bottomInfo.wide :global(.scroll.split .border) {
        border-inline-end: 2px solid var(--primary-lighter);
        overflow-y: auto;
    }

    .drawerInfo {
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }

    .right.row {
        flex-direction: row-reverse;
    }

    .right :global(.border) {
        border-top: 2px solid var(--primary-lighter);
    }
    .right.row :global(.border) {
        border: none;
        border-inline-end: 2px solid var(--primary-lighter);
        min-width: 50%;
    }

    .right.row :global(.textfield .picker) {
        left: unset !important;
        right: 0;
    }
</style>
