<script lang="ts">
    import type { Display } from "electron"
    import { onMount, tick } from "svelte"
    import { uid } from "uid"
    import { OUTPUT } from "../../../../types/Channels"
    import { Main } from "../../../../types/IPC/Main"
    import type { Output } from "../../../../types/Output"
    import { requestMain } from "../../../IPC/main"
    import { activePopup, currentOutputSettings, outputs, outputState, stageShows, toggleOutputEnabled } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { send } from "../../../utils/request"
    import { keysToID, sortByName } from "../../helpers/array"
    import { deleteAction } from "../../helpers/clipboard"
    import Icon from "../../helpers/Icon.svelte"
    import { addOutput, toggleOutputs } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import { areScreensOn, getScreens, toggleScreens, type ScreenGroup } from "../../menuBar/menuBar"
    import PreviewOutput from "../../output/preview/PreviewOutput.svelte"
    import { openSettings } from "../../settings/openSettings"
    import Tip from "../Tip.svelte"

    type Screen = Output & { id: string }

    let displays: Display[] = []
    onMount(async () => {
        displays = (await requestMain(Main.GET_DISPLAYS)) || []
    })

    // LIST

    $: screens = sortByName(keysToID($outputs)) as Screen[]
    $: groups = [
        { id: "audience", list: screens.filter((a) => !a.stageOutput) },
        { id: "stage", list: screens.filter((a) => a.stageOutput) }
    ] as { id: ScreenGroup; list: Screen[] }[]
    $: isOn = { audience: areScreensOn("audience", $outputs, $outputState), stage: areScreensOn("stage", $outputs, $outputState) }

    $: if (screens.length && !$outputs[$currentOutputSettings || ""]) currentOutputSettings.set((screens.find((a) => a.enabled && !a.stageOutput) || screens[0]).id)

    // SELECTED

    $: selectedId = $currentOutputSettings || ""
    $: screen = $outputs[selectedId] as Output | undefined
    $: isStage = !!screen?.stageOutput
    $: audienceInUse = groups[0].list.filter((a) => a.enabled)
    $: isLastAudience = !isStage && !!screen?.enabled && audienceInUse.length < 2
    $: positionLocked = !!screen?.boundsLocked || !!screen?.forcedResolution?.width

    const isSameBounds = (a: any, b: any) => ["x", "y", "width", "height"].every((key) => a?.[key] === b?.[key])
    const CUSTOM = "custom"
    // the display can be stored, while the screen has been moved since
    $: currentDisplay = displays.find((a) => isSameBounds(a.bounds, screen?.bounds))?.id.toString() || CUSTOM

    $: displayOptions = [...displays.map((a, i) => ({ value: a.id.toString(), label: a.label || `${translateText("screen_configuration.display")} ${i + 1}`, data: `${a.bounds.width} x ${a.bounds.height}${a.internal ? ` (${translateText("screen_configuration.built_in")})` : ""}` })), ...(currentDisplay !== CUSTOM ? [] : [{ value: CUSTOM, label: translateText("screen_configuration.no_output") }])]
    $: layoutOptions = sortByName(keysToID($stageShows)).map((a) => ({ value: a.id, label: a.name }))

    function update(values: Partial<Output>, id = selectedId) {
        outputs.update((a) => {
            if (a[id]) a[id] = { ...a[id], ...values }
            return a
        })
    }

    function setBounds(bounds: Partial<Output["bounds"]>, display: string | null = null) {
        if (!screen) return
        update({ bounds: { ...screen.bounds, ...bounds }, screen: display })
        send(OUTPUT, ["UPDATE_BOUNDS"], { ...$outputs[selectedId], id: selectedId })
    }

    function setDisplay(displayId: string) {
        const display = displays.find((a) => a.id.toString() === displayId)
        if (!display) return

        const { x, y, width, height } = display.bounds
        setBounds({ x, y, width, height }, displayId)
    }

    function setEnabled(enabled: boolean) {
        const id = selectedId
        const showNow = enabled && isOn[isStage ? "stage" : "audience"]
        toggleOutputEnabled.set(true) // disable preview output transitions (to prevent visual svelte bug)

        setTimeout(() => {
            if (!$outputs[id]) return
            outputs.update((a) => {
                a[id].enabled = enabled
                if (!enabled) a[id].hideFromPreview = false
                return a
            })

            if (enabled) {
                send(OUTPUT, ["CREATE"], { ...$outputs[id], id })
                if (showNow) toggleOutputs([id], { state: true })
            } else {
                send(OUTPUT, ["REMOVE"], { id })
            }
        }, 100)
    }

    // ADD / REMOVE

    /** a display that is not used by the app window or another screen */
    function getFreeDisplay() {
        const used = Object.values($outputs).filter((a) => a.enabled && !a.invisible)
        const isAppDisplay = (a: Display) => window.screenX >= a.bounds.x && window.screenX < a.bounds.x + a.bounds.width && window.screenY >= a.bounds.y && window.screenY < a.bounds.y + a.bounds.height
        return displays.find((a) => !isAppDisplay(a) && !used.some((output) => isSameBounds(output.bounds, a.bounds)))
    }

    let message = ""
    $: if (selectedId) message = ""

    function add(group: ScreenGroup) {
        const layouts = sortByName(keysToID($stageShows))
        if (group === "stage" && !layouts.length) {
            message = "screen_configuration.no_layouts"
            return
        }

        const display = getFreeDisplay()
        const { x, y, width, height } = display?.bounds || { x: 0, y: 0, width: 1920, height: 1080 }
        const position = { bounds: { x, y, width, height }, screen: display?.id.toString() || null }
        const showNow = !!display && isOn[group]
        toggleOutputEnabled.set(true)

        let id = ""
        if (group === "stage") {
            id = uid()
            outputs.update((a) => ({ ...a, [id]: { enabled: false, active: true, name: layouts[0].name || translateText("screen_configuration.stage"), color: "#555555", stageOutput: layouts[0].id, ...position } }))
        } else {
            const style = groups[0].list[0]?.style
            id = addOutput(false, style, false, translateText("screen_configuration.audience"))
        }

        currentOutputSettings.set(id)
        // it would cover the app if there is nowhere else to show it
        update({ ...position, enabled: !!display }, id)
        if (!display) {
            // after the selected screen has changed
            tick().then(() => (message = "screen_configuration.no_free_display"))
            return
        }

        send(OUTPUT, ["CREATE"], { ...$outputs[id], id })
        if (showNow) toggleOutputs([id], { state: true })
    }

    function remove() {
        deleteAction({ id: "output", data: [{ id: selectedId }] })
    }

    function openMore() {
        activePopup.set(null)
        openSettings("display_settings")
    }
</script>

<div class="config">
    <div class="list">
        {#each groups as group}
            <div class="group" data-testid="screens_{group.id}">
                <div class="header">
                    <p><T id="screen_configuration.{group.id}" /></p>
                    <MaterialButton icon="add" title="screen_configuration.add_{group.id}" on:click={() => add(group.id)} />
                    <MaterialToggleSwitch label="" title="menu_bar.{isOn[group.id] ? 'disable' : 'enable'}_{group.id}" small checked={isOn[group.id]} disabled={!getScreens(group.id, $outputs).length} on:change={(e) => toggleScreens(group.id, e.detail)} />
                </div>

                {#each group.list as item}
                    <button class="screen" class:selected={selectedId === item.id} class:unused={!item.enabled} on:click={() => currentOutputSettings.set(item.id)}>
                        <Icon id={item.stageOutput ? "stage" : "display_settings"} size={1.1} white />
                        <span class="name">{item.name || "—"}</span>
                        <span class="size">
                            {#if item.enabled}{item.bounds?.width} x {item.bounds?.height}{:else}<T id="screen_configuration.off" />{/if}
                        </span>
                    </button>
                {:else}
                    <p class="empty"><T id="screen_configuration.no_stage" /></p>
                {/each}
            </div>
        {/each}
    </div>

    {#if screen}
        <div class="details">
            <h3>{screen.name || "—"} <span>{screen.bounds?.width} x {screen.bounds?.height}</span></h3>

            <div class="preview">
                {#key selectedId}
                    {#if screen.enabled}
                        <PreviewOutput outputId={selectedId} disableTransitions />
                    {:else}
                        <p><T id="screen_configuration.off" /></p>
                    {/if}
                {/key}
            </div>

            {#if message}
                <Tip value={message} bottom={10} />
            {/if}
            {#if positionLocked}
                <Tip value="screen_configuration.locked" bottom={10} />
            {/if}

            {#key selectedId}
                <MaterialTextInput label="screen_configuration.name" value={screen.name} on:change={(e) => e.detail && update({ name: e.detail })} />
                {#if isStage}
                    <MaterialDropdown label="screen_configuration.layout" value={screen.stageOutput || ""} options={layoutOptions} on:change={(e) => update({ stageOutput: e.detail })} />
                {/if}
                {#if !screen.invisible}
                    <MaterialDropdown label="screen_configuration.output" value={currentDisplay} options={displayOptions} disabled={positionLocked || !displays.length} on:change={(e) => setDisplay(e.detail)} />
                {/if}
                <InputRow>
                    <MaterialNumberInput label="screen_configuration.width" value={screen.bounds?.width || 0} min={40} max={16000} disabled={positionLocked} on:change={(e) => setBounds({ width: e.detail })} />
                    <MaterialNumberInput label="screen_configuration.height" value={screen.bounds?.height || 0} min={40} max={16000} disabled={positionLocked} on:change={(e) => setBounds({ height: e.detail })} />
                </InputRow>
                <MaterialToggleSwitch label="screen_configuration.use_screen" title={isLastAudience ? "screen_configuration.last_audience" : ""} checked={screen.enabled} disabled={isLastAudience} on:change={(e) => setEnabled(e.detail)} />
            {/key}

            <div class="buttons">
                <MaterialButton variant="outlined" icon="settings" style="flex: 1;" on:click={openMore}>
                    <T id="screen_configuration.more" />
                </MaterialButton>
                <MaterialButton variant="outlined" icon="delete" style="flex: 1;" title={isLastAudience ? "screen_configuration.last_audience" : ""} disabled={isLastAudience} on:click={remove}>
                    <T id="screen_configuration.remove" />
                </MaterialButton>
            </div>
        </div>
    {/if}
</div>

<style>
    .config {
        display: flex;
        gap: 20px;
        width: 900px;
        max-width: 100%;
        font-size: 0.85em;
    }

    .list {
        display: flex;
        flex-direction: column;
        gap: 20px;
        width: 290px;
        flex-shrink: 0;
    }

    .group {
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        overflow: hidden;
    }

    .header {
        display: flex;
        align-items: center;
        min-height: 44px;
        padding-inline-start: 12px;
        border-bottom: 1px solid var(--primary-lighter);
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

    .screen {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 10px 12px;

        background-color: transparent;
        color: var(--text);
        font: inherit;
        border: none;
        border-inline-start: 3px solid transparent;
        cursor: pointer;
        text-align: start;
    }
    .screen:hover {
        background-color: var(--hover);
    }
    .screen.selected {
        background-color: var(--focus);
        border-inline-start-color: var(--secondary);
    }
    .screen.unused {
        opacity: 0.5;
    }
    .screen .name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .screen .size {
        font-size: 0.85em;
        opacity: 0.6;
        white-space: nowrap;
    }

    .empty {
        padding: 12px;
        opacity: 0.6;
    }

    .details {
        flex: 1;
        min-width: 0;
    }
    h3 {
        margin-bottom: 10px;
        color: var(--text);
    }
    h3 span {
        margin-inline-start: 8px;
        font-size: 0.8em;
        font-weight: normal;
        opacity: 0.6;
    }

    .preview {
        display: flex;
        align-items: center;
        justify-content: center;
        aspect-ratio: 16 / 9;
        max-height: 280px;
        width: 100%;
        margin-bottom: 12px;

        background-color: black;
        color: white;
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        overflow: hidden;
    }

    .buttons {
        display: flex;
        gap: 5px;
        margin-top: 12px;
    }
</style>
