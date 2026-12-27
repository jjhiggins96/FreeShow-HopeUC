<script lang="ts">
    import { drawerTabsData, labelsDisabled, special, templateCategories, templates } from "../../../stores"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortObject } from "../../helpers/array"
    import { setDrawerTabData } from "../../helpers/historyHelpers"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import { getFolderAccess, getFolderPath, getFolderTree, isFolderArchived, isInFolder } from "../../helpers/themeFolders"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { createThemeFolder, setFolderClosed } from "../../themes/openThemes"
    import NavigationSections from "./NavigationSections.svelte"
    import { isTheme } from "../../helpers/themeSlides"

    const profile = getAccess("templates")
    $: readOnly = profile.global === "read"

    $: activeSubTab = $drawerTabsData.templates?.activeSubTab || ""

    $: categoriesList = keysToID($templateCategories).filter((a) => getFolderAccess(profile, $templateCategories, a.id) !== "none")
    $: unarchivedCategoriesList = categoriesList.filter((a) => !isFolderArchived($templateCategories, a.id))
    $: archivedCategoriesList = categoriesList.filter((a) => isFolderArchived($templateCategories, a.id))

    $: allVisibleTemplates = keysToID($templates).filter((a) => a && isTheme($templates, a.id) && getFolderAccess(profile, $templateCategories, a.category) !== "none" && a?.settings?.mode !== "text")
    $: unarchivedTemplates = allVisibleTemplates.filter((a) => !isFolderArchived($templateCategories, a.category))
    $: uncategorizedTemplatesLength = unarchivedTemplates.filter((a) => a.category === null || !$templateCategories[a.category]).length

    $: closedFolders = ($special.closedThemeFolders || []) as string[]

    let sections: any[] = []
    $: if (closedFolders)
        sections = [
            [
                { id: "all", label: "category.all", icon: "all", count: unarchivedTemplates.length },
                { id: "unlabeled", label: "category.unlabeled", icon: "noIcon", count: uncategorizedTemplatesLength, hidden: !uncategorizedTemplatesLength && activeSubTab !== "unlabeled" }
            ],
            [{ id: "TITLE", label: "theming.folders" }, ...convertToButton(unarchivedCategoriesList), ...(archivedCategoriesList.length ? [{ id: "SEPARATOR", label: "actions.archive_title" }, ...convertToButton(archivedCategoriesList)] : [])]
        ]

    function convertToButton(categories: any[]) {
        return getFolderTree($templateCategories, sortObject(categories, "name") as any[]).map((a) => {
            const count = allVisibleTemplates.filter((template) => isInFolder($templateCategories, template.category, a.id)).length
            const readOnly = getFolderAccess(profile, $templateCategories, a.id) !== "write"
            const isClosed = (id: string) => closedFolders.includes(id)
            const hidden = getFolderPath($templateCategories, a.id).slice(0, -1).some(isClosed)
            const folder = { depth: a.depth, hasSubfolders: a.hasSubfolders, closed: isClosed(a.id), toggle: () => toggleFolder(a.id) }
            return { id: a.id, label: a.name, icon: a.icon || "folder", count, readOnly, hidden, folder, customIcon: !!a.icon, boxedIcon: true }
        })
    }

    function toggleFolder(id: string) {
        const close = !closedFolders.includes(id)
        setFolderClosed(id, close)

        // the open folder would be hidden
        if (close && activeSubTab !== id && isInFolder($templateCategories, activeSubTab, id)) setDrawerTabData("templates", id)
    }

    function updateName(e: any) {
        const { id, value } = e.detail
        templateCategories.update((a) => {
            if (a[id].default) delete a[id].default
            a[id].name = value
            return a
        })
    }
</script>

<NavigationSections {sections} active={activeSubTab} on:rename={updateName}>
    <div slot="section_1" style="padding: 8px;{categoriesList.length ? 'padding-top: 12px;' : ''}">
        <MaterialButton style="width: 100%;" title="new.folder" variant="outlined" disabled={readOnly} on:click={() => createThemeFolder()} small>
            <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
            {#if !$labelsDisabled}<T id="new.folder" />{/if}
        </MaterialButton>
    </div>
</NavigationSections>
