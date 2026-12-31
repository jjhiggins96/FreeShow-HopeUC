<script lang="ts">
    import type { SideTools } from "../../../../types/Tabs"
    import { actions, actionTags, activeActionTagFilter, activePage, activePopup, activeSideTool, activeTimers, activeTimerTagFilter, activeVariableTagFilter, obsData, popupData, selected, special, timers, timerTags, variables, variableTags } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { actionTimeouts, stopAllActionTimeouts } from "../../actions/actions"
    import { openDrawer } from "../../edit/scripts/edit"
    import OBSInfo from "../../drawer/info/OBSInfo.svelte"
    import AudioTool from "./AudioTool.svelte"
    import OverlayTool from "./OverlayTool.svelte"
    import MoodButtons from "../../visuals/MoodButtons.svelte"
    import StageTool from "./StageTool.svelte"
    import Actions from "../../drawer/pages/Actions.svelte"
    import OBS from "../../drawer/pages/OBS.svelte"
    import Variables from "../../drawer/pages/Variables.svelte"
    import TimerInfo from "../../drawer/timers/TimerInfo.svelte"
    import Timers from "../../drawer/timers/Timers.svelte"
    import { keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import Button from "../../inputs/Button.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    // Timers, actions, audio, overlays and stage layouts in the right column (these used to be in the drawer)

    /** height of the whole right column */
    export let availableHeight = 0
    export let fill = true // use the rest of the column

    const access = { timer: getAccess("timers"), actions: getAccess("actions"), audio: getAccess("audio"), overlays: getAccess("overlays"), stage: getAccess("stage"), variables: getAccess("variables") }

    // variables & OBS only appear when they're in use
    // a new installation has one unused number variable ("default")
    $: hasVariables = Object.entries($variables).some(([id, a]) => id !== "default" || Number(a.number || 0) !== 0)
    let tabs: { id: SideTools; name: string; icon: string }[] = []
    $: tabs = [
        { id: "timer" as const, name: "tabs.timers", icon: "timer", show: true },
        { id: "actions" as const, name: "tabs.actions", icon: "actions", show: true },
        { id: "audio" as const, name: "tabs.audio", icon: "audio", show: true },
        { id: "overlays" as const, name: "tabs.overlays", icon: "overlays", show: true },
        { id: "stage" as const, name: "stage.layouts", icon: "stage", show: true },
        { id: "visuals" as const, name: "menu.visuals", icon: "visuals", show: getAccess("media").global !== "none" },
        { id: "variables" as const, name: "tabs.variables", icon: "variable", show: hasVariables },
        { id: "obs" as const, name: "OBS", icon: "player", show: !!$obsData.enabled }
    ].filter((a) => a.show && access[a.id]?.global !== "none")

    $: active = tabs.find((a) => a.id === $activeSideTool)?.id || tabs[0]?.id
    $: closed = !!$special.sideToolsClosed

    function openTab(id: SideTools) {
        // click the opened tab to close the panel
        const close = !closed && active === id
        activeSideTool.set(id)
        special.update((a) => ({ ...a, sideToolsClosed: close }))
    }

    // CREATE

    const newNames = { timer: "new.timer", actions: "new.action", variables: "new.variable" }
    function createNew() {
        selected.set({ id: null, data: [] })
        if (active === "actions") popupData.set({})
        activePopup.set(active === "timer" ? "timer" : active === "actions" ? "action" : "variable")
    }

    // TAGS

    const filters = { timer: activeTimerTagFilter, actions: activeActionTagFilter, variables: activeVariableTagFilter }
    $: allTags = { timer: $timerTags, actions: $actionTags, variables: $variableTags }
    $: allItems = { timer: $timers, actions: $actions, variables: $variables }
    $: activeFilter = active === "timer" ? $activeTimerTagFilter : active === "actions" ? $activeActionTagFilter : active === "variables" ? $activeVariableTagFilter : []
    // only the ones that are used, or selected
    $: tags = sortByName(keysToID(allTags[active] || {})).filter((tag) => access[active]?.[tag.id] !== "none" && (activeFilter.includes(tag.id) || Object.values(allItems[active] || {}).some((a: any) => a?.tags?.includes(tag.id))))

    function toggleTag(id: string) {
        filters[active].set(activeFilter.includes(id) ? activeFilter.filter((a) => a !== id) : [...activeFilter, id])
    }

    $: listHeight = Math.min(420, Math.max(130, availableHeight * 0.4))
</script>

{#if tabs.length}
    <div class="sideTools" class:fill={fill && !closed} data-testid="side_tools">
        <div class="tabs">
            {#each tabs as tab}
                {@const isActive = !closed && active === tab.id}
                <MaterialButton style="flex: 1;min-width: 0;padding: 0.45em 0.5em;justify-content: center;border-radius: 0;" title={tab.name} {isActive} on:click={() => openTab(tab.id)} tab>
                    <Icon id={tab.icon} size={1.2} white={isActive} />
                </MaterialButton>
            {/each}
        </div>

        {#if !closed}
            {#if newNames[active] || active === "overlays" || active === "stage" || active === "visuals"}
                <div class="heading">
                    <p>
                        {#key active}<T id={tabs.find((a) => a.id === active)?.name || ""} />{/key}
                    </p>
                    {#if newNames[active]}
                        <MaterialButton style="padding: 0.4em 0.6em;" icon="add" title={newNames[active]} disabled={access[active]?.global === "read"} on:click={createNew} />
                    {:else if active === "overlays"}
                        <MaterialButton style="padding: 0.4em 0.6em;" icon="edit" title="overlays.edit" on:click={() => openDrawer("overlays")} />
                    {:else if active === "visuals"}
                        <MaterialButton style="padding: 0.4em 0.6em;" icon="edit" title="visuals.open" on:click={() => activePage.set("visuals")} />
                    {/if}
                </div>
            {/if}

            {#if tags.length}
                <div class="tags">
                    {#each tags as tag}
                        <button class="tag" class:active={activeFilter.includes(tag.id)} style="--color: {tag.color || 'var(--text)'};" on:click={() => toggleTag(tag.id)}>{tag.name || "—"}</button>
                    {/each}
                </div>
            {/if}

            <div class="list" style={fill ? "" : `flex: none;height: ${listHeight}px;`}>
                <div class="items">
                    {#if active === "timer"}
                        <Timers searchValue="" compact />
                    {:else if active === "actions"}
                        <Actions searchValue="" compact />
                    {:else if active === "audio"}
                        <AudioTool />
                    {:else if active === "overlays"}
                        <OverlayTool />
                    {:else if active === "stage"}
                        <StageTool />
                    {:else if active === "visuals"}
                        <MoodButtons />
                    {:else if active === "variables"}
                        <Variables searchValue="" compact />
                    {:else if active === "obs"}
                        <OBS searchValue="" />
                        <OBSInfo />
                    {/if}
                </div>
            </div>

            {#if active === "timer" && $activeTimers.length > 1}
                <TimerInfo />
            {/if}
        {/if}

        <!-- always visible, so a waiting action can be stopped -->
        {#if $actionTimeouts > 0}
            <Button on:click={stopAllActionTimeouts} style="width: 100%;" center dark>
                <Icon id="stop" size={1.2} right />
                <T id="media.stop" />
                {#if $actionTimeouts > 1}
                    <span style="opacity: 0.5;margin-inline-start: 5px;">({$actionTimeouts})</span>
                {/if}
            </Button>
        {/if}
    </div>
{/if}

<style>
    .sideTools {
        display: flex;
        flex-direction: column;

        margin: 5px;
        overflow: hidden;

        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 10px;
    }

    .sideTools.fill {
        flex: 1;
    }

    .tabs {
        display: flex;
        flex-shrink: 0;
        background-color: var(--primary);
    }

    .heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
        min-height: 29px;
        padding-inline-start: 10px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .heading p {
        font-size: 0.9em;
        font-weight: bold;
    }

    .list {
        position: relative;
        flex: 1;
        min-height: 130px;
    }
    /* the number of items should not change the height */
    .items {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        overflow-x: hidden;
    }

    .tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        padding: 5px;
    }
    .tag {
        padding: 1px 8px;

        background: transparent;
        color: var(--color);
        border: 1px solid var(--color);
        border-radius: 20px;

        font-family: inherit;
        font-size: 0.8em;
        cursor: pointer;
    }
    .tag:hover {
        opacity: 1;
    }
    .tag.active {
        opacity: 1;
        font-weight: bold;
        box-shadow: inset 0 0 0 1px var(--color);
    }
</style>
