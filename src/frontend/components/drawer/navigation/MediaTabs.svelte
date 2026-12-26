<script lang="ts">
    import type { ContentProviderId } from "../../../../electron/contentProviders/base/types"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { drawerTabsData, media, mediaFolders, providerConnections, special } from "../../../stores"
    import { keysToID } from "../../helpers/array"
    import { countFolderMediaItems } from "../../helpers/media"
    import { MEDIA_BIN_ID, mediaBinUpdated } from "../media/mediaBin"
    import NavigationSections from "./NavigationSections.svelte"

    $: activeSubTab = $drawerTabsData.media?.activeSubTab || ""

    $: allFolders = keysToID($mediaFolders)
    $: binPath = $mediaFolders[MEDIA_BIN_ID]?.path || ""
    $: favoritesListLength = Object.values($media).filter((a) => !a.audio && a.favourite).length

    let allCount = 0
    let folderLengths: { [key: string]: number } = {}
    $: if (allFolders.length || $mediaBinUpdated) getCounts()
    async function getCounts() {
        const folderPaths = allFolders.map((a) => a.path || "")
        const data = keysToID((await requestMain(Main.READ_FOLDER, { path: folderPaths })) || {})
        const newFolderLengths: { [key: string]: number } = {}
        allCount = 0

        folderPaths.forEach((folderPath) => {
            const count = countFolderMediaItems(folderPath, data)
            newFolderLengths[folderPath] = count.folder + count.video + count.image + (folderPath === binPath ? count.audio : 0)
            allCount += count.video + count.image
        })

        folderLengths = newFolderLengths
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

    let sections: any[] = []
    $: sections = [
        [
            { id: MEDIA_BIN_ID, label: "media.bin", icon: "media", count: folderLengths[binPath] },
            { id: "all", label: "category.all", icon: "all", count: allCount },
            { id: "favourites", label: "category.favourites", icon: "star", count: favoritesListLength, hidden: !favoritesListLength && activeSubTab !== "favourites" }
        ],
        ...(curriculumProviders.length ? [[{ id: "TITLE", label: "Curriculum" }, ...curriculumProviders.map((a) => ({ id: a.providerId, label: a.displayName, icon: "web" }))]] : []),
        [{ id: "inputs", label: "emitters.inputs", icon: "input" }, "SEPARATOR", { id: "online", label: "media.online", icon: "web" }].filter(Boolean)
    ]
</script>

<!-- linked folders are no longer listed (files are dropped in the media bin instead), but their files are still in "All" -->
<NavigationSections {sections} active={activeSubTab} />
