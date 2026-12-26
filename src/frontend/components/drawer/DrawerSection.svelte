<script lang="ts">
    import { setContext } from "svelte"
    import type { DrawerTabIds } from "../../../types/Tabs"

    // the category lists use the active drawer tab, unless a section is set

    export let id: DrawerTabIds
    setContext("drawerId", id)
</script>

<slot />
