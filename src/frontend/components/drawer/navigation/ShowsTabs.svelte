<script lang="ts">
    import type { TrimmedShow } from "../../../../types/Show"
    import { activeDrawerTab, activeProfile, categories, drawerTabsData, labelsDisabled, shows, special } from "../../../stores"
    import { hasNewerUpdate } from "../../../utils/common"
    import { getAccess } from "../../../utils/profile"
    import { keysToID, sortObject } from "../../helpers/array"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { getFolderAccess, getFolderPath, getFolderTree, isFolderArchived, isInFolder } from "../../helpers/themeFolders"
    import { setDrawerTabData } from "../../helpers/historyHelpers"
    import NavigationSections from "./NavigationSections.svelte"
    import { createShowFolder, setShowFolderClosed } from "./showFolders"

    $: profile = $activeProfile ? getAccess("shows") : {}
    $: readOnly = profile.global === "read"

    $: activeSubTab = $drawerTabsData.shows?.activeSubTab || ""

    $: categoriesList = keysToID($categories)
    $: unarchivedCategoriesList = categoriesList.filter((a) => !isFolderArchived($categories, a.id) && getFolderAccess(profile, $categories, a.id) !== "none")
    $: archivedCategoriesList = categoriesList.filter((a) => isFolderArchived($categories, a.id))

    let currentShows: TrimmedShow[] = []
    $: if ($shows) updateShows()
    async function updateShows() {
        if (await hasNewerUpdate("SHOWS_TABS", 200)) return
        currentShows = Object.values($shows)
    }

    $: allVisibleShows = currentShows.filter((a) => a && !a.private && getFolderAccess(profile, $categories, a.category) !== "none")
    $: unarchivedShows = allVisibleShows.filter((a) => !isFolderArchived($categories, a.category))
    // $: archivedShows = currentShows.filter((a) => a.category !== null && $categories[a.category]?.isArchive)
    $: uncategorizedShowsLength = unarchivedShows.filter((a) => a.category === null || !$categories[a.category]).length
    // $: lockedShowsLength = allVisibleShows.filter((a) => a.locked).length
    // $: songNumberShowsLength = allVisibleShows.filter((a) => a.quickAccess?.number).length

    $: closedFolders = ($special.closedShowFolders || []) as string[]

    let sections: any[] = []
    $: sections = [
        [
            { id: "all", label: "category.all", icon: "all", count: unarchivedShows.length },
            // { id: "number", label: "meta.number", icon: "number", count: songNumberShowsLength, hidden: !songNumberShowsLength },
            // { id: "locked", label: "output.state_locked", icon: "locked", count: lockedShowsLength, hidden: !lockedShowsLength },
            { id: "unlabeled", label: "category.unlabeled", icon: "noIcon", count: uncategorizedShowsLength, hidden: !uncategorizedShowsLength && activeSubTab !== "unlabeled" } // , boxedIcon: true
        ],
        [...convertToButton(unarchivedCategoriesList, closedFolders), ...(archivedCategoriesList.length ? [{ id: "SEPARATOR", label: "actions.archive_title" }, ...convertToButton(archivedCategoriesList, closedFolders)] : [])]
    ]

    function convertToButton(list: any[], closedFolders: string[]) {
        return getFolderTree($categories, sortObject(list, "name") as any[]).map((a: any) => {
            const action = a.action
            const template = a.template
            const metadata = a.metadata?.display
            const count = allVisibleShows.filter((show) => isInFolder($categories, show.category, a.id)).length
            const readOnly = getFolderAccess(profile, $categories, a.id) !== "write"
            const isClosed = (id: string) => closedFolders.includes(id)
            const hidden = getFolderPath($categories, a.id).slice(0, -1).some(isClosed)
            const folder = { depth: a.depth, hasSubfolders: a.hasSubfolders, closed: isClosed(a.id), toggle: () => toggleFolder(a.id) }
            return { id: a.id, label: a.name, icon: a.icon, action, template, metadata, count, readOnly, hidden, folder, customIcon: true, boxedIcon: true }
        })
    }

    function toggleFolder(id: string) {
        const close = !closedFolders.includes(id)
        setShowFolderClosed(id, close)

        // the open category would be hidden
        if (close && activeSubTab !== id && isInFolder($categories, activeSubTab, id)) setDrawerTabData("shows", id)
    }

    $: openCategory = $activeDrawerTab === "shows" && $categories[activeSubTab] ? activeSubTab : ""

    function updateName(e: any) {
        const { id, value } = e.detail
        categories.update((a) => {
            if (a[id].default) delete a[id].default
            a[id].name = value
            return a
        })
    }
</script>

<NavigationSections {sections} active={activeSubTab} on:rename={updateName}>
    <div slot="section_1" style="padding: 8px;{categoriesList.length ? 'padding-top: 12px;' : ''}">
        <MaterialButton style="width: 100%;" title={openCategory ? "theming.new_subfolder" : "new.category"} variant="outlined" disabled={readOnly} on:click={() => createShowFolder(openCategory)} small>
            <Icon id="add" size={$labelsDisabled ? 0.9 : 1} white={$labelsDisabled} />
            {#if !$labelsDisabled}{#key openCategory}<T id={openCategory ? "theming.new_subfolder" : "new.category"} />{/key}{/if}
        </MaterialButton>
    </div>
</NavigationSections>
