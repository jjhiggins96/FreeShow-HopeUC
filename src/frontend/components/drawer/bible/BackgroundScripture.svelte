<script lang="ts">
    import { drawerTabsData } from "../../../stores"
    import Scripture from "./Scripture.svelte"

    // Keeps the live verse going when the Bibles page isn't open (next/previous verse, actions, remotes)
</script>

<div style="display: none;">
    <Scripture active={$drawerTabsData.scripture?.activeSubTab || null} searchValue="" background />
</div>
