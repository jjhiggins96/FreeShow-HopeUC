<script lang="ts">
    import { onDestroy } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import Icon from "../../../components/helpers/Icon.svelte"
    import T from "../../../components/helpers/T.svelte"
    import MaterialButton from "../../../components/inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../../components/inputs/MaterialDropdown.svelte"
    import MaterialTextInput from "../../../components/inputs/MaterialTextInput.svelte"
    import Loader from "../../../components/main/Loader.svelte"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup, activeProject, ai, projects, projectView, shows } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import { createDraft, findSong, hasScripture, type DraftTarget } from "../../builder/createDraft"
    import { textToSlides, type BuilderMode, type DraftItem, type DraftItemType } from "../../builder/draft"
    import { BUILDER_PROVIDERS, builderState, cancelRequest, getBuilderProvider, requestDraft, resetBuilder } from "../../builder/request"

    // Describe a service or slides, review the draft, then create it. Nothing here changes what's on the screens.

    $: draft = $builderState.draft
    $: provider = getBuilderProvider($ai.llm?.provider)

    // SETUP

    let showSetup = !getBuilderProvider($ai.llm?.provider)
    let setupId: string = getBuilderProvider($ai.llm?.provider)?.id || "anthropic"
    $: setupProvider = getBuilderProvider(setupId) || BUILDER_PROVIDERS[0]
    let key = ""
    let checkingKey = false
    let keyError = ""

    async function saveKey() {
        const providerId = setupProvider.id
        checkingKey = true
        keyError = ""
        const isValid = await requestMain(Main.AI_SET_KEY, { providerId, key: key.trim() })
        checkingKey = false

        if (!isValid) {
            keyError = "ai_builder.key_error"
            return
        }

        key = ""
        ai.update((a) => ({ ...a, llm: { ...a.llm, provider: providerId, model: "" } }))
        showSetup = false
    }

    // MODEL

    let models: { value: string; label: string }[] = []
    $: if (showSetup && provider && provider.id === setupId) loadModels(provider.id, provider.model)
    async function loadModels(providerId: (typeof BUILDER_PROVIDERS)[number]["id"], defaultModel: string) {
        const list: any = await requestMain(Main.AI_GET_MODELS, { providerId })
        models = Array.isArray(list) ? list.map((a) => ({ value: a.id, label: a.name })) : []
        if (!models.some((a) => a.value === defaultModel)) models = [{ value: defaultModel, label: defaultModel }, ...models]
    }

    // DRAFT

    const placeholders: Record<BuilderMode, string> = { service: "ai_builder.service_example", slides: "ai_builder.slides_example" }
    const itemIcons: Record<DraftItemType, string> = { section: "section", song: "song", scripture: "scripture", slides: "slide" }

    const setMode = (mode: BuilderMode) => builderState.update((a) => ({ ...a, mode }))
    const setNotes = (e: any) => builderState.update((a) => ({ ...a, notes: e.target.value }))

    let change = ""
    async function applyChange() {
        if (!change.trim() || $builderState.loading) return
        await requestDraft(change)
        if (!$builderState.error) change = ""
    }

    function updateItem(id: string, data: Partial<DraftItem>) {
        updateItems((items) => items.map((a) => (a.id === id ? { ...a, ...data } : a)))
    }
    function removeItem(id: string) {
        updateItems((items) => items.filter((a) => a.id !== id))
    }
    function moveItem(index: number, offset: number) {
        updateItems((items) => {
            const newItems = [...items]
            newItems.splice(index + offset, 0, ...newItems.splice(index, 1))
            return newItems
        })
    }
    function updateItems(update: (items: DraftItem[]) => DraftItem[]) {
        builderState.update((a) => (a.draft ? { ...a, draft: { ...a.draft, items: update(a.draft.items) } } : a))
    }
    const setName = (e: any) => builderState.update((a) => (a.draft ? { ...a, draft: { ...a.draft, name: e.detail } } : a))

    // check that the bible has the text of each reference
    let scriptureFound: { [reference: string]: boolean } = {}
    let checkTimeout: NodeJS.Timeout | undefined
    $: if (draft) {
        clearTimeout(checkTimeout)
        checkTimeout = setTimeout(checkScriptures, 400)
    }
    async function checkScriptures() {
        const references = ($builderState.draft?.items || []).filter((a) => a.type === "scripture").map((a) => a.title.trim())
        for (const reference of references) {
            if (!reference || scriptureFound[reference]) continue
            const found = await hasScripture(reference)
            scriptureFound = { ...scriptureFound, [reference]: found }
        }
    }
    onDestroy(() => clearTimeout(checkTimeout))

    function getStatus(item: DraftItem, _updater: any): { text: string; warning?: boolean } | null {
        const title = item.title.trim()
        if (item.type === "song") {
            const song = findSong(title)
            if (!song) return { text: translateText("ai_builder.song_missing"), warning: true }
            return { text: `${translateText("ai_builder.song_found")} ${song.name}` }
        }
        if (item.type === "scripture") {
            if (scriptureFound[title] === undefined) return { text: translateText("ai_builder.scripture_checking") }
            return scriptureFound[title] ? { text: translateText("ai_builder.scripture_found") } : { text: translateText("ai_builder.scripture_missing"), warning: true }
        }
        if (item.type === "slides") return { text: `${textToSlides(item.text).length} ${translateText("ai_builder.slides_count")}` }
        return null
    }

    // CREATE

    $: openEvent = !$projectView && $activeProject ? $projects[$activeProject] : null
    let selectedTarget: DraftTarget | "" = ""
    $: defaultTarget = getDefaultTarget($builderState.mode, !!openEvent)
    $: target = selectedTarget === "current" && !openEvent ? defaultTarget : selectedTarget || defaultTarget
    $: targetOptions = [
        { value: "new", label: translateText("ai_builder.target_new") },
        ...(openEvent ? [{ value: "current", label: `${translateText("ai_builder.target_current")} ${openEvent.name || translateText("main.unnamed")}` }] : []),
        // songs & sections need an event
        ...(draft?.items.some((a) => a.type === "slides" || a.type === "scripture") ? [{ value: "library", label: translateText("ai_builder.target_library") }] : [])
    ]
    function getDefaultTarget(mode: BuilderMode, isOpen: boolean): DraftTarget {
        if (mode === "service") return "new"
        return isOpen ? "current" : "library"
    }

    let creating = false
    async function create() {
        if (!draft || creating) return
        creating = true

        try {
            const missing = await createDraft(draft, target)
            if (missing.length) newToast(`${translateText("ai_builder.scripture_not_added")} ${missing.join(", ")}`)
            resetBuilder()
            activePopup.set(null)
        } catch (err) {
            console.error("Could not create from draft:", err)
            builderState.update((a) => ({ ...a, error: "ai_builder.error_create" }))
        }
        creating = false
    }

    function keydown(e: KeyboardEvent) {
        if (e.key !== "Enter" || (!e.ctrlKey && !e.metaKey)) return
        e.preventDefault()
        if ($builderState.notes.trim() && !$builderState.loading) requestDraft()
    }
</script>

<div class="builder" data-testid="ai_builder">
    {#if showSetup}
        <p class="intro"><T id="ai_builder.setup" /></p>

        <MaterialDropdown
            label="ai.provider"
            value={setupId}
            options={BUILDER_PROVIDERS.map((a) => ({ value: a.id, label: `${a.name} (${a.company})` }))}
            on:change={(e) => {
                setupId = e.detail
                key = ""
                keyError = ""
            }}
        />
        <MaterialTextInput label="ai.api_key" value={key} type="password" pasteBtn on:input={(e) => (key = e.detail)} />

        <p class="hint">
            <T id="ai_builder.key_hint" />
            <button class="link" on:click={() => sendMain(Main.URL, setupProvider.keyUrl)}>{translateText("ai_builder.get_key")} {setupProvider.name}</button>
        </p>
        <p class="hint"><T id="ai_builder.privacy" /></p>

        {#if keyError}<p class="error"><T id={keyError} /></p>{/if}

        {#if provider && provider.id === setupId && models.length}
            <MaterialDropdown label="ai.model" options={models} value={$ai.llm?.model || provider.model} defaultValue={provider.model} on:change={(e) => ai.update((a) => ({ ...a, llm: { ...a.llm, model: e.detail } }))} />
        {/if}

        <div class="buttons">
            {#if provider}
                <MaterialButton variant="outlined" icon="back" on:click={() => (showSetup = false)} white><T id="actions.back" /></MaterialButton>
            {/if}
            <MaterialButton variant="contained" icon="check" style="flex: 1;" disabled={!key.trim() || checkingKey} on:click={saveKey}>
                <T id={checkingKey ? "ai_builder.checking_key" : "ai_builder.save_key"} />
            </MaterialButton>
        </div>
    {:else if $builderState.loading}
        <div class="loading">
            <Loader />
            <p><T id="ai_builder.working" /></p>
            <MaterialButton variant="outlined" icon="close" on:click={cancelRequest} white><T id="popup.cancel" /></MaterialButton>
        </div>
    {:else if draft}
        <p class="intro"><T id="ai_builder.review" /></p>

        {#if target === "new"}
            <MaterialTextInput label="ai_builder.event_name" value={draft.name} placeholder={translateText("ai_builder.event_name_auto")} on:input={setName} />
        {/if}

        <div class="items">
            {#each draft.items as item, i (item.id)}
                {@const status = getStatus(item, [scriptureFound, $shows])}
                <div class="item {item.type}" data-testid="ai_builder_item">
                    <div class="row">
                        <Icon id={itemIcons[item.type]} size={1.1} white={item.type === "section"} />
                        <input class="edit" value={item.title} aria-label={translateText(`ai_builder.type_${item.type}`)} placeholder={translateText(`ai_builder.type_${item.type}`)} on:input={(e) => updateItem(item.id, { title: e.currentTarget.value })} />
                        <MaterialButton icon="up" title="ai_builder.move_up" disabled={i === 0} on:click={() => moveItem(i, -1)} white />
                        <MaterialButton icon="down" title="ai_builder.move_down" disabled={i === draft.items.length - 1} on:click={() => moveItem(i, 1)} white />
                        <MaterialButton icon="delete" title="settings.remove" on:click={() => removeItem(item.id)} white />
                    </div>
                    {#if item.type === "slides"}
                        <textarea class="edit" rows={Math.min(10, Math.max(3, item.text.split("\n").length))} value={item.text} on:input={(e) => updateItem(item.id, { text: e.currentTarget.value })} />
                    {/if}
                    {#if status}<p class="status" class:warning={status.warning}>{status.text}</p>{/if}
                </div>
            {/each}
        </div>

        <form class="change" on:submit|preventDefault={applyChange}>
            <input class="edit" bind:value={change} placeholder={translateText("ai_builder.change_example")} aria-label={translateText("ai_builder.change")} />
            <MaterialButton variant="outlined" icon="ai" disabled={!change.trim()} on:click={applyChange} white><T id="ai_builder.change" /></MaterialButton>
        </form>

        {#if $builderState.error}<p class="error">{translateText($builderState.error)}</p>{/if}

        <MaterialDropdown label="ai_builder.target" value={target} options={targetOptions} on:change={(e) => (selectedTarget = e.detail)} />

        <div class="buttons">
            <MaterialButton variant="outlined" icon="back" title="ai_builder.start_over_tip" on:click={() => builderState.update((a) => ({ ...a, draft: null, error: "" }))} white><T id="ai_builder.start_over" /></MaterialButton>
            <MaterialButton variant="contained" icon="add" style="flex: 1;" disabled={creating || !draft.items.length} on:click={create} data-testid="ai_builder_create"><T id="timer.create" /></MaterialButton>
        </div>
    {:else}
        <div class="modes">
            <MaterialButton variant="outlined" icon="project" isActive={$builderState.mode === "service"} on:click={() => setMode("service")} white><T id="ai_builder.mode_service" /></MaterialButton>
            <MaterialButton variant="outlined" icon="slide" isActive={$builderState.mode === "slides"} on:click={() => setMode("slides")} white><T id="ai_builder.mode_slides" /></MaterialButton>
        </div>

        <!-- svelte-ignore a11y-autofocus -->
        <textarea class="edit notes" rows="9" autofocus value={$builderState.notes} aria-label={translateText("ai_builder.notes")} placeholder={translateText(placeholders[$builderState.mode])} on:input={setNotes} on:keydown={keydown} />

        {#if $builderState.error}<p class="error">{translateText($builderState.error)}</p>{/if}

        <div class="buttons">
            <MaterialButton variant="outlined" icon="settings" title="ai_builder.settings" on:click={() => (showSetup = true)} white>{provider?.name || ""}</MaterialButton>
            <MaterialButton variant="contained" icon="ai" style="flex: 1;" disabled={!$builderState.notes.trim()} on:click={() => requestDraft()} data-testid="ai_builder_generate"><T id="ai_builder.generate" /></MaterialButton>
        </div>
        <p class="hint"><T id="ai_builder.nothing_live" /></p>
    {/if}
</div>

<style>
    .builder {
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: 46vw;
        min-width: 480px;
        max-width: 100%;
    }

    p {
        white-space: normal;
    }
    .hint {
        font-size: 0.8em;
        opacity: 0.7;
    }
    .error {
        color: #ff8080;
        overflow-wrap: anywhere;
    }

    .link {
        background: none;
        border: none;
        padding: 0;
        font: inherit;
        color: var(--text);
        text-decoration: underline;
        cursor: pointer;
    }

    .buttons,
    .modes,
    .change {
        display: flex;
        gap: 8px;
    }
    .modes :global(button) {
        flex: 1;
        padding: 12px;
    }

    .loading {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 18px;
        padding: 40px 0;
    }

    input,
    textarea {
        width: 100%;
        padding: 8px 10px;
        font: inherit;
        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        resize: vertical;
    }
    input:focus,
    textarea:focus {
        outline: 1px solid var(--secondary);
    }
    input::placeholder,
    textarea::placeholder {
        color: var(--text);
        opacity: 0.45;
    }

    .items {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .item {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 6px 6px 6px 12px;
        border-radius: 8px;
        background-color: var(--primary-darkest);
    }
    .item.section {
        background-color: transparent;
        margin-top: 6px;
    }
    .item.section input {
        font-weight: bold;
    }
    .row {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .row :global(button) {
        padding: 8px;
    }
    .item textarea {
        font-size: 0.9em;
    }
    .status {
        font-size: 0.75em;
        opacity: 0.7;
    }
    .status.warning {
        color: #ffb84d;
        opacity: 1;
    }
</style>
