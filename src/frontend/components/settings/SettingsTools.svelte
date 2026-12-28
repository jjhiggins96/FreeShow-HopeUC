<script lang="ts">
    import { Main } from "../../../types/IPC/Main"
    import type { Popups } from "../../../types/Main"
    import type { SettingsTabs } from "../../../types/Tabs"
    import { sendMain } from "../../IPC/main"
    import { activePopup, ai, dataPath, os, outputs, popupData, settingsTab } from "../../stores"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { openLooks } from "./openSettings"

    export let tab: SettingsTabs | null = null
    $: openedTab = tab || $settingsTab

    // OPEN

    function open(id: Popups) {
        popupData.set({})
        activePopup.set(id)
    }

    function openLog() {
        sendMain(Main.OPEN_LOG)
    }
    function openAppData() {
        sendMain(Main.OPEN_APPDATA)
    }
    function openUserData() {
        sendMain(Main.OPEN_FOLDER_PATH, $dataPath)
    }
</script>

{#if openedTab === "general"}
    <div class="bottom">
        <MaterialButton variant="outlined" icon="info" on:click={() => open("manage_metadata")} small>
            <T id="popup.manage_metadata" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="dynamic" on:click={() => open("manage_dynamic_values")} small>
            <T id="popup.manage_dynamic_values" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="emitter" on:click={() => open("manage_emitters")} small>
            <T id="popup.manage_emitters" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="text" on:click={() => open("manage_fonts")} small>
            <T id="popup.manage_fonts" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="star" on:click={() => open("manage_icons")} small>
            <T id="popup.manage_icons" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="color" on:click={() => open("manage_colors")} small>
            <T id="popup.manage_colors" />
        </MaterialButton>
    </div>
{:else if openedTab === "display_settings"}
    <div class="bottom">
        {#if Object.values($outputs).filter((o) => !o.invisible).length > 1}
            <MaterialButton variant="outlined" icon="screen" on:click={() => open("output_selector")} small>
                <T id="popup.output_selector" />
            </MaterialButton>
        {/if}
        <!-- in the menu bar on macOS -->
        {#if $os.platform !== "darwin"}
            <MaterialButton variant="outlined" icon="looks" on:click={openLooks} small>
                <T id="looks.edit" />
            </MaterialButton>
        {/if}
    </div>
{:else if openedTab === "ai"}
    {#if $ai.enabled}
        <div class="bottom">
            <MaterialButton variant="outlined" icon="ai" on:click={() => open("ai_model_manager")} small>
                <T id="popup.ai_model_manager" />
            </MaterialButton>
        </div>
    {/if}
{:else if openedTab === "other"}
    <div class="bottom">
        <MaterialButton variant="outlined" icon="document" on:click={openLog} small>
            <T id="actions.open_error_log" />
        </MaterialButton>
        <MaterialButton variant="outlined" icon="folder" on:click={openAppData} small>
            <T id="actions.open_app_data_folder" />
        </MaterialButton>
        <!-- in settings>Files we can press "Open in system" on the user data folder, so we don't need this! - but it makes sense to have it next to "Open app data folder" -->
        <MaterialButton variant="outlined" icon="folder" on:click={openUserData} small>
            <T id="actions.open_user_data_folder" />
        </MaterialButton>
    </div>
{/if}

<style>
    .bottom {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
        gap: 4px;

        margin-top: 20px;
    }

    .bottom :global(button) {
        justify-content: left;
        /* border-width: 0; */
        box-shadow: none;
    }
</style>
