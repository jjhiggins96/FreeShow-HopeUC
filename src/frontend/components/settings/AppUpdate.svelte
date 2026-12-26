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
    p.error {
        opacity: 1;
    }
</style>
