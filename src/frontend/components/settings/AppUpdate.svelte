<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { Main } from "../../../types/IPC/Main"
    import type { UpdateStatus } from "../../../types/Main"
    import { requestMain, sendMain } from "../../IPC/main"
    import { version } from "../../stores"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"

    /** look for a version right away (opened from the menu bar) */
    export let checkNow = false

    let status: UpdateStatus = { state: "idle" }
    $: busy = status.state === "checking" || status.state === "downloading" || status.state === "installing"

    // a download keeps going when settings is closed, so pick it up again
    let poll: NodeJS.Timeout | undefined
    onMount(async () => {
        requestMain(Main.UPDATE_PREVIOUS).then((v) => (previousVersion = v || ""))
        await refresh()
        if (checkNow && !busy && status.state !== "available") check()
    })
    onDestroy(() => clearInterval(poll))

    async function refresh() {
        status = (await requestMain(Main.UPDATE_STATUS)) || status

        clearInterval(poll)
        if (busyState(status)) poll = setInterval(refresh, 1000)
    }

    function busyState({ state }: UpdateStatus) {
        return state === "downloading" || state === "installing"
    }

    async function check() {
        status = { state: "checking" }
        status = (await requestMain(Main.UPDATE_CHECK, undefined, undefined, 20000)) || { state: "error", error: "check" }
    }

    // the version to switch back to, kept on this computer
    let previousVersion = ""
    let confirmGoBack = false
    function goBack() {
        confirmGoBack = false
        sendMain(Main.UPDATE_GO_BACK)
        setTimeout(refresh, 300)
    }

    function install() {
        sendMain(Main.UPDATE_INSTALL)
        setTimeout(refresh, 300)
    }
</script>

<div class="update">
    {#if status.state === "available"}
        <MaterialButton variant="contained" style="width: 100%;" icon="download" on:click={install}>
            <T id="app_update.install" />
        </MaterialButton>
    {:else}
        <MaterialButton variant="outlined" style="width: 100%;" icon="download" disabled={busy} on:click={check}>
            <T id="app_update.get_latest" />
        </MaterialButton>
    {/if}

    <p class:error={status.state === "error"}>
        {#if status.state === "checking"}
            <T id="app_update.checking" />
        {:else if status.state === "latest"}
            <T id="app_update.latest" /> (v{$version})
        {:else if status.state === "available"}
            v{$version} → v{status.version}. <T id="app_update.available_tip" />
        {:else if status.state === "downloading"}
            <T id="app_update.downloading" /> {status.percent}%
        {:else if status.state === "installing"}
            <T id="app_update.installing" />
        {:else if status.state === "unsupported"}
            <T id="app_update.unsupported" />
        {:else if status.state === "error"}
            <T id="app_update.error_{status.error}" />
        {:else}
            v{$version}
        {/if}
    </p>

    {#if previousVersion && confirmGoBack}
        <div class="confirm" data-testid="go_back_confirm">
            <strong><T id="app_update.go_back" /> {previousVersion}? <T id="app_update.go_back_sure" /></strong>
            <p><T id="app_update.go_back_tip" /></p>
            <div class="buttons">
                <MaterialButton variant="outlined" style="flex: 1;" on:click={() => (confirmGoBack = false)}>
                    <T id="app_update.go_back_no" />
                </MaterialButton>
                <MaterialButton variant="contained" style="flex: 1;" icon="undo" disabled={busy} on:click={goBack}>
                    <T id="app_update.go_back_yes" />
                </MaterialButton>
            </div>
        </div>
    {:else if previousVersion}
        <MaterialButton variant="outlined" style="width: 100%;margin-top: 10px;" icon="undo" disabled={busy} on:click={() => (confirmGoBack = true)}>
            <T id="app_update.go_back" />&nbsp;{previousVersion}
        </MaterialButton>
    {/if}
</div>

<style>
    .update {
        margin-bottom: 20px;
    }

    p {
        margin-top: 6px;
        text-align: center;
        white-space: normal;
        font-size: 0.9em;
        opacity: 0.8;
    }
    .confirm {
        margin-top: 10px;
        padding: 12px;
        border: 2px solid var(--secondary);
        border-radius: 8px;
        text-align: center;
        white-space: normal;
    }
    .buttons {
        display: flex;
        gap: 8px;
        margin-top: 10px;
    }

    p.error {
        opacity: 1;
    }
</style>
