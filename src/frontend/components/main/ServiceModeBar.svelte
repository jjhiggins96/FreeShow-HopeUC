<script lang="ts">
    import { activePage, focusMode } from "../../stores"
    import { getAccess } from "../../utils/profile"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { showServiceOrder } from "./serviceMode"

    // the centre of the top bar while in service mode

    $: serviceOrderActive = $focusMode && $activePage === "show"
</script>

<span class="service">
    <MaterialButton style="padding: 0.3em 1em;" isActive={serviceOrderActive} title="service_mode.service_order_tip" on:click={showServiceOrder}>
        <Icon id="project" size={1.2} white={serviceOrderActive} />
        <p><T id="service_mode.service_order" /></p>
    </MaterialButton>
    {#if getAccess("scripture").global !== "none"}
        <MaterialButton style="padding: 0.3em 1em;" isActive={$activePage === "scripture"} title="menu._title_scripture" on:click={() => activePage.set("scripture")}>
            <Icon id="scripture" size={1.2} white={$activePage === "scripture"} />
            <p><T id="menu.scripture" /></p>
        </MaterialButton>
    {/if}
</span>

<style>
    .service {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .service p {
        margin-inline-start: 6px;
    }
</style>
