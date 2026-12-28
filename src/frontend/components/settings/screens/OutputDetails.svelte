<!-- Settings of one output of a screen, or of the overlap of two -->

<script lang="ts">
    import type { Display } from "electron"
    import type { Output } from "../../../../types/Output"
    import { getBlend, getCorners, getScreenOutputs, type BlendMode, type OutputColor } from "../../../../types/ScreenLayout"
    import { translateText } from "../../../utils/language"
    import { newToast } from "../../../utils/common"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialCheckbox from "../../inputs/MaterialCheckbox.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import { getDisplay, getDisplayName, getNdiName, getOutputName, getTarget, getTargetBounds, recreate, setOutputKind, TARGETS, updateBlend, updateScreen, updateScreenOutput } from "./screenConfiguration"

    export let id: string
    export let screen: Output
    export let displays: Display[]
    export let selected: number
    export let selectedBlend: number | null

    const OUTPUT_TABS = ["hardware", "color", "corner_pin", "alpha_key"]
    const BLEND_TABS = ["edge_blend", "color_adjustment"]
    let tab = "hardware"
    $: isBlend = selectedBlend !== null && !!screen.arrangement
    $: tabs = isBlend ? BLEND_TABS : OUTPUT_TABS
    $: isNdi = !!screen.invisible && !!screen.ndi
    $: activeTab = tabs.includes(tab) && !(tab === "alpha_key" && !isNdi) ? tab : tabs[0]

    $: output = getScreenOutputs(screen)[selected] || getScreenOutputs(screen)[0]
    $: display = screen.invisible ? null : getDisplay(output, displays)
    $: name = getOutputName(screen, output, displays)
    $: locked = !!screen.boundsLocked || !!screen.forcedResolution?.width

    const update = (values: Parameters<typeof updateScreenOutput>[2]) => updateScreenOutput(id, selected, values)

    // HARDWARE

    const OTHER = "other"
    $: kind = output.placeholder ? "placeholder" : isNdi ? "ndi" : display ? display.id.toString() : OTHER
    $: kindOptions = [...displays.map((a) => ({ value: a.id.toString(), label: getDisplayName(a, displays), data: `${a.bounds.width} x ${a.bounds.height}` })), ...(screen.arrangement ? [] : [{ value: "ndi", label: translateText("screen_configuration.ndi") }]), { value: "placeholder", label: translateText("screen_configuration.placeholder") }, ...(kind === OTHER ? [{ value: OTHER, label: name }] : [])]
    function setKind(value: string) {
        if (value === kind || value === OTHER) return
        if (value === "ndi") newToast("toast.output_capture_enabled")
        setOutputKind(id, selected, value, displays)
    }

    $: target = display ? getTarget(output.bounds, display.bounds) : ""
    let chosenCustom = ""
    $: customKey = `${id}_${selected}_${kind}`
    $: isCustom = target === "custom" || chosenCustom === customKey
    $: targetOptions = [...TARGETS.map((a) => ({ value: a.id, label: a.columns * a.rows === 1 ? translateText("screen_configuration.full") : `${a.columns} x ${a.rows}`, data: a.columns * a.rows === 1 ? "" : `${translateText("screen_configuration.part")} ${a.index + 1}` })), { value: "custom", label: translateText("screen_configuration.custom") }]
    function setTarget(value: string) {
        chosenCustom = value === "custom" ? customKey : ""
        const bounds = display && getTargetBounds(value, display.bounds)
        if (bounds) update({ bounds })
    }

    const setBounds = (values: Partial<typeof output.bounds>) => update({ bounds: { ...output.bounds, ...values } })

    function setName(value: string) {
        if (!value) return
        if (!isNdi) return update({ name: value })
        updateScreen(id, { ndiData: { ...screen.ndiData, name: value } })
        // the name is set when it starts
        recreate(id)
    }

    // COLOR

    const colors = ["brightness", "contrast", "saturation", "red", "green", "blue"] as const
    const slider = { min: -1, max: 1, step: 0.01 }
    $: color = { enabled: false, ...output.colorAdjust } as OutputColor
    const setColor = (values: Partial<OutputColor>) => update({ colorAdjust: { ...color, ...values } })

    // CORNER PIN

    const cornerNames = ["top_left", "top_right", "bottom_right", "bottom_left"]
    // in the order they are on the display
    const cornerOrder = [0, 1, 3, 2]
    $: cornersEnabled = !!output.cornerPin?.enabled
    $: corners = getCorners(output.cornerPin)
    $: cornerLimit = { x: Math.floor(output.bounds.width / 4), y: Math.floor(output.bounds.height / 4) }
    const setCorners = (enabled: boolean, list = corners) => update({ cornerPin: { enabled, corners: list } })

    // EDGE BLEND

    $: blend = screen.arrangement ? getBlend(screen.arrangement, selectedBlend || 0) : null
    const setBlend = (values: Parameters<typeof updateBlend>[2]) => updateBlend(id, selectedBlend || 0, values)
    const modes: BlendMode[] = ["linear", "cubic", "quadratic"]
    $: modeOptions = modes.map((value) => ({ value, label: translateText(`screen_configuration.${value}`) }))
</script>

<div class="details" data-testid="output_details">
    <p class="name">{isBlend ? `${translateText("screen_configuration.edge_blend")} ${(selectedBlend || 0) + 1} - ${(selectedBlend || 0) + 2}` : name}</p>

    <div class="tabs" role="tablist">
        {#each tabs as tabId}
            {@const disabled = tabId === "alpha_key" && !isNdi}
            <button role="tab" aria-selected={activeTab === tabId} class:active={activeTab === tabId} {disabled} data-title={disabled ? translateText("screen_configuration.alpha_key_tip") : ""} on:click={() => (tab = tabId)}>
                <T id="screen_configuration.{tabId}" />
            </button>
        {/each}
    </div>

    {#key `${id}_${isBlend ? "blend" + selectedBlend : selected}`}
        <div class="page">
            {#if activeTab === "hardware"}
                <div class="columns">
                    <div>
                        <MaterialDropdown label="screen_configuration.output" value={kind} options={kindOptions} disabled={locked} on:change={(e) => setKind(e.detail)} />
                        {#if output.placeholder || isNdi}
                            <MaterialTextInput label="screen_configuration.name" value={isNdi ? getNdiName(screen) : output.name || ""} on:change={(e) => setName(e.detail)} />
                        {/if}
                        <InputRow>
                            <MaterialNumberInput label="screen_configuration.width" value={output.bounds.width} min={40} max={16000} disabled={locked || (!!display && !isCustom)} on:change={(e) => setBounds({ width: e.detail })} />
                            <MaterialNumberInput label="screen_configuration.height" value={output.bounds.height} min={40} max={16000} disabled={locked || (!!display && !isCustom)} on:change={(e) => setBounds({ height: e.detail })} />
                        </InputRow>
                    </div>
                    <div>
                        {#if display}
                            {@const area = display.bounds}
                            <MaterialDropdown label="screen_configuration.output_target" value={isCustom ? "custom" : target} options={targetOptions} disabled={locked} on:change={(e) => setTarget(e.detail)} />
                            {#if isCustom}
                                <InputRow>
                                    <MaterialNumberInput label="screen_configuration.left" value={output.bounds.x - area.x} min={0} max={area.width - 40} disabled={locked} on:change={(e) => setBounds({ x: area.x + e.detail })} />
                                    <MaterialNumberInput label="screen_configuration.top" value={output.bounds.y - area.y} min={0} max={area.height - 40} disabled={locked} on:change={(e) => setBounds({ y: area.y + e.detail })} />
                                </InputRow>
                            {/if}
                        {:else if output.placeholder}
                            <p class="tip"><T id="screen_configuration.placeholder_tip" /></p>
                        {/if}
                        {#if locked}<p class="tip"><T id="screen_configuration.locked" /></p>{/if}
                    </div>
                </div>
            {:else if activeTab === "color"}
                <div class="top">
                    <MaterialCheckbox label="screen_configuration.adjust_color" small checked={color.enabled} on:change={(e) => setColor({ enabled: e.detail })} />
                    <MaterialButton variant="outlined" icon="reset" small on:click={() => update({ colorAdjust: { enabled: color.enabled } })}><T id="screen_configuration.reset_all" /></MaterialButton>
                </div>
                <div class="grid">
                    {#each colors as key}
                        <MaterialNumberInput label="screen_configuration.{key}" value={color[key] || 0} min={-1} max={1} step={0.05} showSlider sliderValues={slider} disabled={!color.enabled} on:change={(e) => setColor({ [key]: e.detail })} />
                    {/each}
                </div>
            {:else if activeTab === "corner_pin"}
                <div class="top">
                    <MaterialCheckbox label="screen_configuration.use_corner_pin" title="screen_configuration.corner_pin_tip" small checked={cornersEnabled} on:change={(e) => setCorners(e.detail)} />
                    <MaterialButton variant="outlined" icon="reset" small on:click={() => setCorners(cornersEnabled, getCorners(undefined))}><T id="screen_configuration.reset_all" /></MaterialButton>
                </div>
                <div class="columns">
                    {#each cornerOrder as index}
                        <div>
                            <p class="corner"><T id="screen_configuration.{cornerNames[index]}" /></p>
                            <InputRow>
                                <MaterialNumberInput
                                    label="ΔX"
                                    value={corners[index].x}
                                    min={-cornerLimit.x}
                                    max={cornerLimit.x}
                                    disabled={!cornersEnabled}
                                    on:change={(e) =>
                                        setCorners(
                                            true,
                                            corners.map((a, i) => (i === index ? { ...a, x: e.detail } : a))
                                        )}
                                />
                                <MaterialNumberInput
                                    label="ΔY"
                                    value={corners[index].y}
                                    min={-cornerLimit.y}
                                    max={cornerLimit.y}
                                    disabled={!cornersEnabled}
                                    on:change={(e) =>
                                        setCorners(
                                            true,
                                            corners.map((a, i) => (i === index ? { ...a, y: e.detail } : a))
                                        )}
                                />
                            </InputRow>
                        </div>
                    {/each}
                </div>
            {:else if activeTab === "alpha_key"}
                <MaterialCheckbox
                    label="screen_configuration.use_alpha_key"
                    checked={!!screen.transparent}
                    on:change={(e) => {
                        updateScreen(id, { transparent: e.detail })
                        recreate(id)
                    }}
                />
                <p class="tip"><T id="screen_configuration.alpha_key_tip" /></p>
            {:else if activeTab === "edge_blend" && blend}
                <div class="grid">
                    <MaterialNumberInput label="screen_configuration.blend_width" value={blend.width} min={0} max={Math.floor(screen.bounds.width / 2)} on:change={(e) => setBlend({ width: e.detail })} />
                    <MaterialDropdown label="screen_configuration.blend_mode" value={blend.mode} options={modeOptions} on:change={(e) => setBlend({ mode: e.detail })} />
                    <MaterialNumberInput label="screen_configuration.radius" value={blend.radius} min={0.05} max={1} step={0.05} showSlider sliderValues={{ min: 0.05, max: 1, step: 0.01 }} on:change={(e) => setBlend({ radius: e.detail })} />
                    <MaterialNumberInput label="screen_configuration.intensity" value={blend.intensity} min={0} max={1} step={0.05} showSlider sliderValues={{ min: 0, max: 1, step: 0.01 }} on:change={(e) => setBlend({ intensity: e.detail })} />
                </div>
            {:else if activeTab === "color_adjustment" && blend}
                <MaterialNumberInput label="screen_configuration.black_level" value={blend.blackLevel} min={0} max={1} step={0.05} showSlider sliderValues={{ min: 0, max: 1, step: 0.01 }} on:change={(e) => setBlend({ blackLevel: e.detail })} />
                <p class="tip"><T id="screen_configuration.black_level_tip" /></p>
            {/if}
        </div>
    {/key}
</div>

<style>
    .details {
        flex-shrink: 0;
        padding: 10px 14px 14px;
        border-top: 1px solid var(--primary-lighter);
    }

    .name {
        font-weight: bold;
        font-size: 0.95em;
    }

    .tabs {
        display: flex;
        width: fit-content;
        margin: 4px auto 0;
        padding: 2px;
        position: relative;
        z-index: 1;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 7px;
    }
    .tabs button {
        padding: 4px 14px;
        background-color: transparent;
        color: var(--text);
        font: inherit;
        font-size: 0.85em;
        border: none;
        border-radius: 5px;
        cursor: pointer;
    }
    .tabs button.active {
        background-color: var(--focus);
        font-weight: bold;
    }
    .tabs button:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .page {
        margin-top: -14px;
        padding: 26px 12px 12px;
        min-height: 150px;
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
    }

    .columns,
    .grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 5px 16px;
    }

    .top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 4px;
    }

    .corner {
        margin-bottom: 3px;
        font-size: 0.85em;
        opacity: 0.7;
    }

    .tip {
        padding: 8px 4px;
        font-size: 0.85em;
        opacity: 0.7;
        white-space: normal;
    }
</style>
