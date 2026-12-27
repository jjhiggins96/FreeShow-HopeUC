<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Template } from "../../../../types/Show"
    import { activeEdit, activePage, labelsDisabled, mediaOptions, outputs, styles, templateCategories, templates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import { clone, keysToID, sortByName } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import { getResolution } from "../../helpers/output"
    import { getFolderAccess, isShownInFolder } from "../../helpers/themeFolders"
    import T from "../../helpers/T.svelte"
    import FloatingInputs from "../../input/FloatingInputs.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Actions from "../../slide/Actions.svelte"
    import Center from "../../system/Center.svelte"
    import DropArea from "../../system/DropArea.svelte"
    import SelectElem from "../../system/SelectElem.svelte"
    import { createSlideTheme } from "../../themes/openThemes"
    import Card from "../Card.svelte"
    import TemplateSlide from "./TemplateSlide.svelte"
    import { isTheme } from "../../helpers/themeSlides"

    export let active: string | null
    export let searchValue = ""

    const profile = getAccess("templates")
    $: readOnly = getFolderAccess(profile, $templateCategories, active) !== "write"

    $: resolution = getResolution(null, { $outputs, $styles }) // $templates[active || ""]?.settings?.resolution
    let filteredTemplates: (Template & { id: string })[] = []

    let fullFilteredTemplates: (Template & { id: string })[] = []
    $: if ($templates || active || $templateCategories) updateTemplates()

    function updateTemplates() {
        filteredTemplates = sortByName(keysToID(clone($templates)).filter((s) => isTheme($templates, s.id) && isShownInFolder($templateCategories, s.category, active || "all") && getFolderAccess(profile, $templateCategories, s.category) !== "none")).filter((a) => a?.settings?.mode !== "text")

        filterSearch()
    }

    // search
    $: if (searchValue !== undefined) filterSearch()
    const filter = (s: string) => s.toLowerCase().replace(/[.,\/#!?$%\^&\*;:{}=\-_`~()]/g, "")
    function filterSearch() {
        fullFilteredTemplates = clone(filteredTemplates)
        if (searchValue.length > 1) fullFilteredTemplates = fullFilteredTemplates.filter((a) => filter(a.name).includes(filter(searchValue)))
    }

    let nextScrollTimeout: NodeJS.Timeout | null = null
    function wheel(e: any) {
        if (!e.ctrlKey && !e.metaKey) return
        if (nextScrollTimeout) return

        mediaOptions.set({ ...$mediaOptions, columns: Math.max(2, Math.min(10, $mediaOptions.columns + (e.deltaY < 0 ? -100 : 100) / 100)) })

        // don't start timeout if scrolling with mouse
        if (e.deltaY >= 100 || e.deltaY <= -100) return
        nextScrollTimeout = setTimeout(() => {
            nextScrollTimeout = null
        }, 500)
    }

    // lazy loader
    let lazyLoader = 0
    let timeout: NodeJS.Timeout | null = null
    let loaded = false

    onDestroy(() => {
        if (timeout) clearTimeout(timeout)
    })

    $: if (active || searchValue !== undefined) {
        loaded = false
        lazyLoader = 0
    }

    $: if (!loaded && fullFilteredTemplates?.length) {
        if (lazyLoader >= fullFilteredTemplates.length) {
            loaded = true
        } else {
            if (timeout) clearTimeout(timeout)
            timeout = setTimeout(
                () => {
                    const batch = lazyLoader === 0 ? 4 : Math.min(32, lazyLoader * 2)
                    lazyLoader += batch
                },
                lazyLoader === 0 ? 60 : 30
            )
        }
    }

    $: templateWithNonExistentCategory = active === "unlabeled" && filteredTemplates.some((s) => s.category)
    function createNonExistentCategories() {
        const nonexistentCategories = [...new Set(filteredTemplates.map((s) => s.category))].filter((c) => c && !$templateCategories[c]) as string[]

        templateCategories.update((a) => {
            nonexistentCategories.forEach((id) => {
                if (a[id]) return
                a[id] = { name: translateText("main.unnamed") }
            })
            return a
        })
    }

    // themes are put on a song from the menu in the top bar (ThemesMenu.svelte)
    function openTemplate(e: MouseEvent, id: string, isReadOnly: boolean) {
        if (isReadOnly || e.ctrlKey || e.metaKey || e.shiftKey || (e.target as HTMLElement)?.closest(".edit")) return

        activeEdit.set({ type: "template", id, items: [] })
        activePage.set("edit")
    }
</script>

<div style="position: relative;min-height: 100%;" class="context #drawer_templates" on:wheel={wheel}>
    <DropArea id="templates">
        {#if fullFilteredTemplates.length}
            <div class="grid" style="--width: {100 / $mediaOptions.columns}%;">
                {#each fullFilteredTemplates as template, i (template.id)}
                    {@const isReadOnly = readOnly || getFolderAccess(profile, $templateCategories, template.category) !== "write"}

                    <SelectElem id="template" data={template.id} class="context #template_card{template.isDefault && !isReadOnly ? '_default' : ''}{isReadOnly ? '_readonly' : ''}" draggable fill>
                        <Card width={100} label={template.name} renameId="template_{template.id}" icon={template.isDefault ? "protected" : null} color={template.color} {resolution} on:click={(e) => openTemplate(e, template.id, isReadOnly)}>
                            {#if loaded || i < lazyLoader}
                                <!-- icons -->
                                {#if template.settings?.actions?.length}
                                    <Actions columns={$mediaOptions.columns} templateId={template.id} actions={{ slideActions: template.settings?.actions }} />
                                {/if}

                                <TemplateSlide templateId={template.id} {template} preview />
                            {/if}
                        </Card>
                    </SelectElem>
                {/each}
            </div>
        {:else}
            <Center size={1.2} faded>
                {#if filteredTemplates.length}
                    <T id="empty.search" />
                {:else}
                    <T id="empty.general" />
                {/if}
            </Center>
        {/if}
    </DropArea>
</div>

{#if templateWithNonExistentCategory}
    <FloatingInputs side="left" onlyOne>
        <MaterialButton on:click={createNonExistentCategories}>
            <Icon id="autofill" gradient />
            <T id="category.create_nonexistent" />
        </MaterialButton>
    </FloatingInputs>
{/if}

<FloatingInputs onlyOne>
    <MaterialButton disabled={readOnly} icon="add" title="new.template" on:click={() => createSlideTheme()}>
        {#if !$labelsDisabled}<T id="new.template" />{/if}
    </MaterialButton>
</FloatingInputs>

<style>
    .grid {
        display: flex;
        flex-wrap: wrap;
        flex: 1;
        padding: 5px;
        place-content: flex-start;

        padding-bottom: 60px;
    }

    .grid :global(.selectElem) {
        width: var(--width);
        outline-offset: -3px;
    }
    .grid :global(.isSelected) {
        border-radius: 0 !important;
    }
</style>
