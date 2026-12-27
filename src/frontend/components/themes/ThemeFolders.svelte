<script lang="ts">
    import { dictionary, templateCategories } from "../../stores"
    import { translateText } from "../../utils/language"
    import { customIconsColors } from "../../values/customIcons"
    import { keysToID, sortByName } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import { getFolderPath, getParentFolder, isInFolder } from "../helpers/themeFolders"

    // choose a folder of slide themes: the path to the open one, and the folders inside it

    export let folder = ""
    /** folders without any of these are hidden */
    export let themes: { category?: string | null }[]

    // deleted
    $: if (folder && !$templateCategories[folder]) folder = ""

    $: path = folder ? getFolderPath($templateCategories, folder) : []
    $: subfolders = sortByName(
        keysToID($templateCategories)
            .filter((a) => getParentFolder($templateCategories, a.id) === folder && themes.some((theme) => isInFolder($templateCategories, theme.category, a.id)))
            .map((a) => ({ ...a, name: translateText(a.name || "main.unnamed", $dictionary) }))
    )
</script>

{#if folder || subfolders.length}
    <div class="folders" data-testid="theme_folders">
        {#if folder}
            <button on:click={() => (folder = "")}>{translateText("category.all", $dictionary)}</button>
            {#each path as id}
                <Icon id="arrow_right" size={0.9} white />
                <button class:active={id === folder} aria-current={id === folder ? "true" : undefined} on:click={() => (folder = id)}>{translateText($templateCategories[id]?.name || "main.unnamed", $dictionary)}</button>
            {/each}
            {#if subfolders.length}<span class="divider" />{/if}
        {/if}

        {#each subfolders as subfolder (subfolder.id)}
            <button on:click={() => (folder = subfolder.id)}>
                <Icon id={subfolder.icon || "folder"} size={0.8} custom={!!subfolder.icon} color={customIconsColors[subfolder.icon || ""] || ""} white />
                {subfolder.name}
            </button>
        {/each}
    </div>
{/if}

<style>
    .folders {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
        padding: 6px 6px 8px;
    }

    button {
        display: flex;
        align-items: center;
        gap: 6px;
        max-width: 200px;
        padding: 4px 10px;

        font: inherit;
        font-size: 0.85em;
        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 20px;
        cursor: pointer;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    button:hover {
        background-color: var(--hover);
    }
    button.active {
        color: var(--primary-darkest);
        background-color: var(--text);
    }

    .divider {
        width: 1px;
        height: 18px;
        margin: 0 4px;
        background-color: var(--primary-lighter);
    }
</style>
