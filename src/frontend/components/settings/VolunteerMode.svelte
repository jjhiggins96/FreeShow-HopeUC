<script lang="ts">
    import { special } from "../../stores"
    import { newToast } from "../../utils/common"
    import { translateText } from "../../utils/language"
    import { promptCustom } from "../../utils/popup"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { exitServiceMode } from "../main/serviceMode"

    // Shown in place of the settings while volunteer mode is on, and the only way to turn it off (see openSettings)

    async function turnOff() {
        let pin = ""
        if ($special.serviceModePin) {
            pin = await promptCustom(translateText("service_mode.enter_pin"), "password")
            if (!pin) return
        }

        if (!exitServiceMode(pin)) newToast("service_mode.wrong_pin")
    }
</script>

<p><T id="service_mode.is_on" /></p>

<MaterialButton variant="outlined" style="width: 100%;" icon="lock" title="service_mode.exit_tip" on:click={turnOff}>
    <T id="service_mode.exit" />
</MaterialButton>

<style>
    p {
        margin-bottom: 15px;
        opacity: 0.8;
        white-space: normal;
    }
</style>
