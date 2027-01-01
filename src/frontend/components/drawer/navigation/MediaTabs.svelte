<script lang="ts">
    import type { ContentProviderId } from "../../../../electron/contentProviders/base/types"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { drawerTabsData, media, mediaFolders, providerConnections, special } from "../../../stores"
    import { keysToID } from "../../helpers/array"
    import { countFolderMediaItems } from "../../helpers/media"
    import { mediaBinUpdated } from "../media/mediaBin"
    import NavigationSections from "./NavigationSections.svelte"

    /** "media" has the files, and "inputs" everything live & online */
    export let group: "media" | "inputs"

    $: activeSubTab = $drawerTabsData.media?.activeSubTab || ""

    $: allFolders = keysToID($mediaFolders)
    $: favoritesListLength = Object.values($media).filter((a) => !a.audio && a.favourite).length

    let allCount = 0
    $: if (group === "media" && (allFolders.length || $mediaBinUpdated)) getCounts()
    async function getCounts() {
        const folderPaths = allFolders.map((a) => a.path || "")
        const data = keysToID((await requestMain(Main.READ_FOLDER, { path: folderPaths })) || {})
        allCount = 0

        folderPaths.forEach((folderPath) => {
            const count = countFolderMediaItems(folderPath, data)
            allCount += count.video + count.image
        })
    }

    // Content providers with libraries, and are currently connected
    let contentProviders: { providerId: ContentProviderId; displayName: string; hasContentLibrary: boolean }[] = []
    $: if ($providerConnections) getProviders()
    function getProviders() {
        requestMain(Main.GET_CONTENT_PROVIDERS).then((allProviders) => {
            if (!allProviders) return
            contentProviders = allProviders.filter((p) => p.hasContentLibrary && $providerConnections[p.providerId])
        })
    }

    $: if ($providerConnections) {
        requestMain(Main.GET_CONTENT_PROVIDERS).then((allProviders) => {
            if (!allProviders) return
            contentProviders = allProviders.filter((p) => p.hasContentLibrary && $providerConnections[p.providerId])
        })
    }

    $: curriculumProviders = contentProviders.filter((a) => (a.providerId !== "churchApps" || $special.churchAppsCloudOnly !== true) && a.providerId !== "canva")

    let fileSections: any[] = []
    let inputSections: any[] = []
    $: fileSections = [
        [
            { id: "all", label: "media.all_images_videos", icon: "all", count: allCount },
            { id: "favourites", label: "category.favourites", icon: "star", count: favoritesListLength, hidden: !favoritesListLength && activeSubTab !== "favourites" }
        ]
    ]
    $: inputSections = [
        [
            { id: "inputs", label: "media.cameras_screens", icon: "input" },
            { id: "online", label: "media.online", icon: "web" }
        ],
        ...(curriculumProviders.length ? [[{ id: "TITLE", label: "Curriculum" }, ...curriculumProviders.map((a) => ({ id: a.providerId, label: a.displayName, icon: "web" }))]] : [])
    ]
</script>

<!-- linked folders are no longer listed (files are dropped in the media bin instead), but their files are still in "All" -->
<NavigationSections sections={group === "media" ? fileSections : inputSections} active={activeSubTab} autoSelect={false} />
