<script lang="ts">
    import { activePage, dictionary, focusMode } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { exitServiceMode, hasServiceModePin, showServiceOrder } from "./serviceMode"

    // the centre of the top bar while in service mode

    $: serviceOrderActive = $focusMode && $activePage === "show"

    let askingPin = false
    let pin = ""
    let wrongPin = false
    let pinInput: HTMLInputElement | undefined

    function exit() {
        if (!hasServiceModePin()) {
            exitServiceMode()
            return
        }

        askingPin = true
        pin = ""
        wrongPin = false
        setTimeout(() => pinInput?.focus())
    }

    function submitPin() {
        if (exitServiceMode(pin)) {
            askingPin = false
            return
        }

        wrongPin = true
        pin = ""
        pinInput?.focus()
    }

    function pinKeydown(e: KeyboardEvent) {
        e.stopPropagation()
        if (e.key === "Enter") submitPin()
        else if (e.key === "Escape") askingPin = false
    }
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

    {#if askingPin}
        <span class="pin" class:wrong={wrongPin}>
            <input bind:this={pinInput} bind:value={pin} type="password" inputmode="numeric" placeholder={translateText(wrongPin ? "service_mode.wrong_pin" : "service_mode.enter_pin", $dictionary)} on:keydown={pinKeydown} />
            <MaterialButton style="padding: 0.3em 0.8em;" title="service_mode.exit" on:click={submitPin}>
                <Icon id="check" size={1.1} white />
            </MaterialButton>
            <MaterialButton style="padding: 0.3em 0.8em;" title="actions.cancel" on:click={() => (askingPin = false)}>
                <Icon id="close" size={1.1} white />
            </MaterialButton>
        </span>
    {:else}
        <MaterialButton style="padding: 0.3em 1em;" title="service_mode.exit_tip" on:click={exit}>
            <Icon id="lock" size={1.1} white />
            <p><T id="service_mode.exit" /></p>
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

    .pin {
        display: flex;
        align-items: center;
        gap: 2px;
    }

    .pin input {
        width: 140px;
        padding: 0.35em 0.6em;
        border: 2px solid var(--primary-lighter);
        border-radius: 4px;
        background-color: var(--primary-darker);
        color: var(--text);
        font-size: 1em;
    }

    .pin.wrong input {
        border-color: var(--red);
    }
</style>
