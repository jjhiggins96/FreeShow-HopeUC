<script lang="ts">
    import type { Display } from "electron"
    import { onDestroy, onMount, tick } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import type { Output } from "../../../types/Output"
    import { ARRANGEMENT_LIMITS, getScreenOutputs, getScreenSize, type ArrangementType } from "../../../types/ScreenLayout"
    import { requestMain } from "../../IPC/main"
    import { currentOutputSettings, outputs, outputState, stageShows } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { keysToID, sortByName } from "../helpers/array"
    import { deleteAction } from "../helpers/clipboard"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialCheckbox from "../inputs/MaterialCheckbox.svelte"
    import MaterialColorInput from "../inputs/MaterialColorInput.svelte"
    import MaterialDropdown from "../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../inputs/MaterialNumberInput.svelte"
    import MaterialToggleSwitch from "../inputs/MaterialToggleSwitch.svelte"
    import Tip from "../main/Tip.svelte"
    import { areScreensOn, getScreens, toggleScreens, type ScreenGroup } from "../menuBar/menuBar"
    import { openScreenOptions } from "./openSettings"
    import OutputDetails from "./screens/OutputDetails.svelte"
    import ScreenCanvas from "./screens/ScreenCanvas.svelte"
    import ScreenMenu, { type ScreenMenuItem } from "./screens/ScreenMenu.svelte"
    import { addScreen, getDisplayName, identify, isArrangement, setArrangement, setScreenEnabled, updateScreen, type ScreenKind } from "./screens/screenConfiguration"

    type Screen = Output & { id: string }

    let displays: Display[] = []
    const getDisplays = async () => (displays = (await requestMain(Main.GET_DISPLAYS)) || [])
    onMount(getDisplays)
    // displays can be connected while this is open
    const displayInterval = setInterval(getDisplays, 3000)
    onDestroy(() => clearInterval(displayInterval))

    // LIST

    $: screens = sortByName(keysToID($outputs)) as Screen[]
    $: groups = [
        { id: "audience", list: screens.filter((a) => !a.stageOutput) },
        { id: "stage", list: screens.filter((a) => a.stageOutput) }
    ] as { id: ScreenGroup; list: Screen[] }[]
    $: isOn = { audience: areScreensOn("audience", $outputs, $outputState), stage: areScreensOn("stage", $outputs, $outputState) }

    $: if (screens.length && !$outputs[$currentOutputSettings || ""]) currentOutputSettings.set((screens.find((a) => a.enabled && !a.stageOutput) || screens[0]).id)

    const getSize = (screen: Output) => {
        const { width, height } = getScreenSize(screen)
        return `${width} x ${height}`
    }

    // SELECTED

    $: selectedId = $currentOutputSettings || ""
    $: screen = $outputs[selectedId] as Output | undefined
    $: isStage = !!screen?.stageOutput
    $: layoutOptions = sortByName(keysToID($stageShows)).map((a) => ({ value: a.id, label: a.name }))

    let selected = 0
    let selectedBlend: number | null = null
    let message = ""
    $: if (selectedId) reset()
    function reset() {
        selected = 0
        selectedBlend = null
        message = ""
    }

    // ARRANGEMENT

    const types = ["single", "mirror", "grouped", "edge_blend"] as const
    $: type = screen?.arrangement?.type || "single"
    $: typeOptions = types.map((value) => ({ value, label: translateText(`screen_configuration.${value}`) }))
    function arrange(newType: string, size: { columns?: number; rows?: number } = {}) {
        setArrangement(selectedId, newType as "single" | ArrangementType, displays, size)
        const count = screen ? getScreenOutputs($outputs[selectedId]).length : 1
        if (selected >= count || newType !== type || selectedBlend !== null) reset()
    }

    // MENUS

    let menu: { type: "add" | "screen"; id: string; x: number; y: number; items: ScreenMenuItem[] } | null = null

    function openAddMenu(group: ScreenGroup, e: CustomEvent) {
        const rect = (e.detail.target as HTMLElement).closest("button")!.getBoundingClientRect()
        const text = (id: string) => translateText(`screen_configuration.${id}`)
        const items: ScreenMenuItem[] = [
            ...displays.map((a) => ({ id: `display:${a.id}`, label: getDisplayName(a, displays), detail: `${a.bounds.width} x ${a.bounds.height}`, icon: "hdmi" })),
            { id: "ndi", label: text("ndi"), icon: "ndi" },
            { id: "placeholder", label: text("placeholder"), icon: "screen" },
            { id: "mirror", label: text("mirror"), icon: "copy", separated: true },
            { id: "grouped", label: text("grouped"), icon: "grid" },
            { id: "edge_blend", label: text("edge_blend"), icon: "gradient" }
        ]
        menu = { type: "add", id: group, x: rect.left, y: rect.bottom + 4, items }
    }

    function openScreenMenu(item: Screen, x: number, y: number) {
        currentOutputSettings.set(item.id)
        const isLast = !item.stageOutput && item.enabled && groups[0].list.filter((a) => a.enabled).length < 2
        const title = isLast ? translateText("screen_configuration.last_audience") : ""
        const items = [
            { id: "rename", label: translateText("actions.rename"), icon: "rename" },
            { id: "toggle", label: translateText(item.enabled ? "screen_configuration.turn_off" : "screen_configuration.turn_on"), icon: item.enabled ? "hide" : "eye", disabled: isLast, title },
            { id: "delete", label: translateText("actions.delete"), icon: "delete", disabled: isLast, title, separated: true, red: true }
        ]
        menu = { type: "screen", id: item.id, x, y, items }
    }

    function selectItem(action: string) {
        if (!menu) return
        const { type: menuType, id } = menu
        menu = null

        if (menuType === "add") return add(id as ScreenGroup, action)
        if (action === "rename") rename(id)
        else if (action === "toggle") setScreenEnabled(id, !$outputs[id]?.enabled)
        else if (action === "delete") deleteAction({ id: "output", data: [{ id }] })
    }

    function add(group: ScreenGroup, action: string) {
        const [kind, displayId] = action.split(":")
        if (kind === "ndi") newToast("toast.output_capture_enabled")
        const id = addScreen(group, kind as ScreenKind, displays, displayId)
        if (!id) {
            message = "screen_configuration.no_layouts"
            return
        }
        if (isArrangement(kind) && getScreenOutputs($outputs[id]).some((a) => a.placeholder)) tick().then(() => (message = "screen_configuration.missing_displays"))
    }

    // RENAME

    let renaming = ""
    async function rename(id: string) {
        renaming = id
        await tick()
        nameInput?.focus()
        nameInput?.select()
    }
    let nameInput: HTMLInputElement | undefined
    function finishRename(save: boolean) {
        const name = nameInput?.value.trim()
        if (save && name && renaming) updateScreen(renaming, { name })
        renaming = ""
    }
    function renameKeydown(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Enter") finishRename(true)
        else if (e.key === "Escape") finishRename(false)
    }

    function startIdentify(kind: "screens" | "outputs") {
        if (!identify(kind, displays)) message = "screen_configuration.nothing_connected"
    }
</script>

<div class="config">
    <div class="side">
        {#each groups as group}
            <div class="group" data-testid="screens_{group.id}">
                <div class="header">
                    <MaterialToggleSwitch label="" title="menu_bar.{isOn[group.id] ? 'disable' : 'enable'}_{group.id}" small checked={isOn[group.id]} disabled={!getScreens(group.id, $outputs).length} on:change={(e) => toggleScreens(group.id, e.detail)} />
                    <p><T id="screen_configuration.{group.id}" /></p>
                    <MaterialButton icon="add" title="screen_configuration.add_{group.id}" on:click={(e) => openAddMenu(group.id, e)} />
                </div>

                <div class="list">
                    {#each group.list as item (item.id)}
                        <div class="row" class:selected={selectedId === item.id} class:unused={!item.enabled} role="none" on:contextmenu|preventDefault|stopPropagation={(e) => openScreenMenu(item, e.clientX, e.clientY)}>
                            {#if renaming === item.id}
                                <input bind:this={nameInput} value={item.name} on:keydown={renameKeydown} on:blur={() => finishRename(true)} />
                            {:else}
                                <button class="screen" on:click={() => currentOutputSettings.set(item.id)} on:dblclick={() => rename(item.id)}>
                                    <span class="name">{item.name || "—"}</span>
                                    <span class="size">
                                        {getSize(item)}{#if !item.enabled}&nbsp;- <T id="screen_configuration.off" />{/if}
                                    </span>
                                </button>
                                <MaterialButton class="more" icon="more" title="screen_configuration.options" on:click={(e) => openScreenMenu(item, e.detail.target.getBoundingClientRect().left, e.detail.target.getBoundingClientRect().bottom + 4)} />
                            {/if}
                        </div>
                    {:else}
                        <p class="empty"><T id="screen_configuration.no_stage" /></p>
                    {/each}
                </div>
            </div>
        {/each}

        <p class="identifyLabel"><T id="screen_configuration.identify" /></p>
        <div class="identify">
            <MaterialButton variant="outlined" title="screen_configuration.identify_screens" on:click={() => startIdentify("screens")} small><T id="screen_configuration.screens" /></MaterialButton>
            <MaterialButton variant="outlined" title="screen_configuration.identify_outputs" on:click={() => startIdentify("outputs")} small><T id="screen_configuration.outputs" /></MaterialButton>
        </div>
    </div>

    {#if screen}
        <div class="main">
            <div class="title">
                <div class="name">
                    <h3>{screen.name || "—"}</h3>
                    <p>{getSize(screen)}</p>
                </div>

                {#key selectedId}
                    {#if isStage}
                        <div style="width: 220px;">
                            <MaterialDropdown label="screen_configuration.layout" value={screen.stageOutput || ""} options={layoutOptions} on:change={(e) => updateScreen(selectedId, { stageOutput: e.detail })} />
                        </div>
                    {:else}
                        <div class="color">
                            <MaterialCheckbox label="screen_configuration.screen_color" title="screen_configuration.screen_color_tip" checked={!!screen.screenColor?.enabled} small on:change={(e) => updateScreen(selectedId, { screenColor: { color: "#000000", ...screen?.screenColor, enabled: e.detail } })} />
                        </div>
                        <div class="swatch">
                            <MaterialColorInput label="screen_configuration.screen_color" noLabel value={screen.screenColor?.color || "#000000"} height={30} width={52} on:input={(e) => updateScreen(selectedId, { screenColor: { enabled: !!screen?.screenColor?.enabled, color: e.detail } })} />
                        </div>
                    {/if}
                {/key}
                <MaterialButton icon="settings" title="screen_configuration.more" on:click={() => openScreenOptions(selectedId)} />
            </div>

            <div class="arrangement">
                <div style="width: 190px;">
                    <MaterialDropdown label="screen_configuration.arrangement" value={type} options={typeOptions} disabled={!!screen.invisible} on:change={(e) => arrange(e.detail)} />
                </div>
                <div class="count">
                    {#if screen.arrangement?.type === "grouped"}
                        <MaterialNumberInput label="screen_configuration.columns" value={screen.arrangement.columns} {...ARRANGEMENT_LIMITS.grouped} on:change={(e) => arrange(type, { columns: e.detail })} />
                        <MaterialNumberInput label="screen_configuration.rows" value={screen.arrangement.rows} {...ARRANGEMENT_LIMITS.grouped} on:change={(e) => arrange(type, { rows: e.detail })} />
                    {:else if screen.arrangement}
                        <MaterialNumberInput label="screen_configuration.outputs" value={screen.arrangement.columns} {...ARRANGEMENT_LIMITS[screen.arrangement.type]} on:change={(e) => arrange(type, { columns: e.detail })} />
                    {/if}
                </div>
            </div>

            <ScreenCanvas {screen} {displays} bind:selected bind:selectedBlend />

            {#if message}
                <Tip value={message} />
            {/if}

            <OutputDetails id={selectedId} {screen} {displays} {selected} {selectedBlend} />
        </div>
    {/if}
</div>

{#if menu}
    {#key menu}
        <ScreenMenu items={menu.items} x={menu.x} y={menu.y} on:select={(e) => selectItem(e.detail)} on:close={() => (menu = null)} />
    {/key}
{/if}

<style>
    .config {
        display: flex;
        flex: 1;
        min-width: 0;
    }

    /* list */

    .side {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        width: 230px;
        background-color: var(--primary-darker);
        border-inline-end: 1px solid var(--primary-lighter);
    }

    .group {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }

    .header {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        height: 38px;
        padding-inline-start: 8px;
        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .group:not(:first-child) .header {
        border-top: 1px solid var(--primary-lighter);
    }
    .header p {
        flex: 1;
        font-weight: bold;
    }
    .header :global(.togglefield) {
        width: 56px;
        flex: none;
        border: none;
        background-color: transparent;
    }
    .header :global(button) {
        height: 100%;
        border-radius: 0;
    }

    .list {
        flex: 1;
        padding: 6px;
        overflow-y: auto;
    }

    .row {
        display: flex;
        align-items: center;
        border-radius: 6px;
    }
    .row:hover {
        background-color: var(--hover);
    }
    .row.selected {
        background-color: var(--focus);
        box-shadow: inset 3px 0 0 var(--secondary);
    }
    .row.unused .screen {
        opacity: 0.5;
    }
    .row :global(.more) {
        padding: 6px !important;
        visibility: hidden;
    }
    .row:hover :global(.more),
    .row.selected :global(.more) {
        visibility: visible;
    }
    .row input {
        width: 100%;
        margin: 6px;
        padding: 6px;
        background-color: var(--primary-darkest);
        color: var(--text);
        font: inherit;
        border: 1px solid var(--secondary);
        border-radius: 4px;
        outline: none;
    }

    .screen {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        padding: 7px 10px;

        background-color: transparent;
        color: var(--text);
        font: inherit;
        border: none;
        cursor: pointer;
        text-align: start;
    }
    .screen .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: bold;
    }
    .screen .size {
        font-size: 0.8em;
        opacity: 0.7;
    }

    .empty {
        padding: 8px;
        font-size: 0.9em;
        opacity: 0.6;
    }

    .identifyLabel {
        padding: 6px 10px 0;
        border-top: 1px solid var(--primary-lighter);
        font-size: 0.8em;
        opacity: 0.7;
    }
    .identify {
        display: flex;
        gap: 6px;
        padding: 4px 8px 8px;
    }
    .identify :global(button) {
        flex: 1;
    }

    /* selected */

    .main {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        overflow-y: auto;
    }

    .title {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
        padding: 8px 8px 8px 14px;
        border-bottom: 1px solid var(--primary-lighter);
    }
    .title .name {
        flex: 1;
        min-width: 0;
    }
    h3 {
        color: var(--text);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .title .name p {
        font-size: 0.8em;
        opacity: 0.7;
    }

    .title .color {
        width: 150px;
        flex-shrink: 0;
    }
    .title .swatch {
        width: 56px;
        flex-shrink: 0;
    }

    .arrangement {
        display: flex;
        justify-content: space-between;
        flex-shrink: 0;
        gap: 10px;
        padding: 8px 8px 0 8px;
        background-color: black;
    }
    .count {
        display: flex;
        gap: 5px;
    }
    .count :global(.textfield) {
        width: 110px;
    }
</style>
