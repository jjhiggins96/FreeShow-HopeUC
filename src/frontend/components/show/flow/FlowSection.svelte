<script lang="ts">
    import { slide } from "svelte/transition"
    import type { ProjectShowRef } from "../../../../types/Projects"
    import { actions, activeProject, projects, special } from "../../../stores"
    import { getActionIcon, runAction } from "../../actions/actions"
    import Icon from "../../helpers/Icon.svelte"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { serviceMode } from "../../main/serviceMode"
    import Section from "../Section.svelte"

    export let section: ProjectShowRef
    export let isActive: boolean

    // a new section needs a name
    let editing = false
    $: isOpen = isActive && !isLocked && (editing || !section.name)
    $: if (!isActive) editing = false

    $: isLocked = $serviceMode || !!$projects[$activeProject || ""]?.sectionsLocked

    $: actionId = section.data?.settings?.triggerAction || $special.sectionTriggerAction || ""
    $: action = $actions[actionId] ? { ...$actions[actionId], id: actionId } : null
</script>

<div class="section context {isLocked ? '' : '#project_section'}" class:isActive style={section.color ? `--color: ${section.color};` : ""}>
    {#if section.data?.time}
        <span class="time">{section.data.time}</span>
    {/if}

    <h3>
        {#if section.name}
            {section.name}
        {:else}
            <span style="opacity: 0.5;"><T id="main.unnamed" /></span>
        {/if}
    </h3>

    <div class="buttons">
        {#if action}
            <MaterialButton title="actions.run_action: <b>{action.name}</b>" on:click={() => runAction(action, { source: "section" })}>
                <Icon id={getActionIcon(actionId)} white />
            </MaterialButton>
        {/if}
        {#if !isLocked}
            <MaterialButton title="menu.edit" isActive={isOpen} on:click={() => (editing = !isOpen)}>
                <Icon id="edit" white={!isOpen} />
            </MaterialButton>
        {/if}
    </div>
</div>

{#if section.notes && !isOpen}
    <p class="notes">{section.notes}</p>
{/if}

{#if isOpen}
    <div class="options" transition:slide={{ duration: 100 }}>
        <Section {section} />
    </div>
{/if}

<style>
    .section {
        --color: var(--primary-lighter);

        display: flex;
        align-items: center;
        gap: 12px;

        min-height: 44px;
        margin: 10px 8px 8px 8px;
        padding: 0 6px 0 14px;

        background-color: var(--primary-darkest);
        border-left: 5px solid var(--color);
        border-radius: 6px;
    }
    .section.isActive {
        outline: 2px solid var(--secondary);
        outline-offset: -2px;
    }

    h3 {
        flex: 1;
        min-width: 0;
        font-size: 1.3em;

        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .time {
        opacity: 0.7;
    }

    .buttons {
        display: flex;
    }

    .notes {
        padding: 0 22px 8px;
        opacity: 0.7;
        white-space: pre-wrap;
    }

    .options {
        position: relative;
        display: flex;
        flex-direction: column;
        min-height: 135px;
        margin: 0 8px 8px 8px;
    }
</style>
