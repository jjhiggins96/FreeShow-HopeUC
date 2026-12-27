<script lang="ts">
    // Shown when nothing is open. This is not a start page: the app opens the last used event.
    import { activeProject, projects, showRecentlyUsedProjects, special } from "../../stores"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Link from "../inputs/Link.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { openingLastEvent } from "../show/lastEvent"
    import Center from "../system/Center.svelte"

    function createProject() {
        history({ id: "UPDATE", location: { page: "show", id: "project" } })
        showRecentlyUsedProjects.set(false)
    }

    let links: string[] = []
    function extractLinksAndCleanText(text: string) {
        links = []

        // extract and remove links from <a> tags
        const textWithoutATags = text.replace(/<a\s[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>.*?<\/a>/gi, (_match, url) => {
            links.push(url)
            return ""
        })
        // extract and remove raw links from plain text
        const finalText = textWithoutATags.replace(/https?:\/\/[^\s<>"']+/gi, (url) => {
            links.push(url)
            return ""
        })

        return finalText.replaceAll("\n", "<br>").replace(/\s+/g, " ").trim()
    }

    $: event = $projects[$activeProject || ""]
    $: hint = !event ? "empty.project_select" : event.shows?.length ? "empty.event_item" : "empty.event"
</script>

{#if !$openingLastEvent}
    <Center class="context #splash">
        {#if $special.splashText}
            <p style="padding-bottom: 30px">
                {@html extractLinksAndCleanText($special.splashText)}
                <span class="links" style="display: flex;flex-direction: column;align-items: center;">
                    {#each links as link}
                        <Link url={link}>
                            {link.replace(/^(https?:\/\/)/, "")}
                            <Icon id="launch" white />
                        </Link>
                    {/each}
                </span>
            </p>
        {/if}

        <p class="hint"><T id={hint} /></p>

        {#if !event}
            <MaterialButton style="margin-top: 15px;" icon="project" title="tooltip.project" on:click={createProject}>
                <T id="new.project" />
            </MaterialButton>
        {/if}
    </Center>
{/if}

<style>
    p {
        overflow: initial;
    }

    .hint {
        opacity: 0.5;
    }
</style>
