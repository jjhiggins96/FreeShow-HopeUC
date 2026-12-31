<script lang="ts">
    import { onDestroy } from "svelte"
    import { io } from "socket.io-client"
    import type { VisualLayerSettings } from "../../types/Visuals"
    import type { VisualsRemoteState } from "../../types/VisualsRemote"
    import { LAYER_RANGES, LAYERS, TINTS, type LayerRange } from "../../frontend/components/visuals/visualsHelper"

    // Moods and clips on an iPad or phone, next to the computer

    const PASSWORD_KEY = "visuals_password"
    // the picture is hidden if no new one arrives (e.g. the screens are off)
    const PICTURE_TIMEOUT = 6000

    const socket = io()

    let status: "connecting" | "password" | "ready" = "connecting"
    let password = ""
    let error = ""
    let waiting = false

    let state: VisualsRemoteState | null = null
    let thumbnails: { [clipId: string]: string } = {}
    const requested = new Set<string>()

    let picture = ""
    let pictureAt = 0

    const send = (channel: string, data: any = null) => socket.emit("REMOTE", { channel, data })

    function access(value: string) {
        password = value
        waiting = true
        send("ACCESS", { page: "visuals", password: value })
    }

    socket.on("connect", () => {
        // the computer forgets the connection when it's lost
        const saved = localStorage.getItem(PASSWORD_KEY)
        if (saved) access(saved)
        else send("PASSWORD", { page: "visuals" })
    })
    socket.on("disconnect", () => {
        if (status === "ready") status = "connecting"
        waiting = false
    })

    const receivers: { [channel: string]: (data: any) => void } = {
        PASSWORD: (data) => {
            if (status === "ready") return
            if (data?.password) status = "password"
            else access("")
        },
        ACCESS: () => {
            // also sent to RemoteShow devices, but always addressed to one
            waiting = false
            error = ""
            status = "ready"
            if (password) localStorage.setItem(PASSWORD_KEY, password)
            requestPicture()
        },
        ERROR: (data) => {
            waiting = false
            if (data?.key === "wrongPass") {
                localStorage.removeItem(PASSWORD_KEY)
                error = "That password isn't right."
                password = ""
            } else if (data?.key === "tooManyAttempts") error = "Too many tries. Wait 5 minutes, then try again."
            else if (data?.key === "overLimit") error = "Too many devices are connected."
            else return
            status = "password"
        },
        VISUALS: (data: VisualsRemoteState) => {
            state = data
            pending = ""
            const ids = [...data.moods.map((a) => a.clipId), ...data.effects.map((a) => a.id), ...data.clips.map((a) => a.id)]
            ids.forEach((id) => {
                if (requested.has(id)) return
                requested.add(id)
                send("VISUALS_THUMBNAIL", id)
            })
        },
        VISUALS_THUMBNAIL: (data: { id: string; image: string }) => {
            if (data.image) thumbnails = { ...thumbnails, [data.id]: data.image }
            else requested.delete(data.id)
        },
        OUTPUT_FRAME: (data: { frame: string }) => {
            picture = data.frame
            pictureAt = Date.now()
        }
    }
    socket.on("REMOTE", (msg) => receivers[msg?.channel]?.(msg.data))

    // LIVE PICTURE

    function requestPicture() {
        if (picture && Date.now() - pictureAt > PICTURE_TIMEOUT) picture = ""
        if (status === "ready" && state?.outputId && !document.hidden) send("OUTPUT_FRAME", { outputId: state.outputId })
    }
    const pictureInterval = setInterval(requestPicture, 1000)
    function visibilityChanged() {
        // don't wait for the next automatic try when the iPad is woken up
        if (!document.hidden && !socket.connected) socket.connect()
    }
    document.addEventListener("visibilitychange", visibilityChanged)

    onDestroy(() => {
        clearInterval(pictureInterval)
        document.removeEventListener("visibilitychange", visibilityChanged)
    })

    // ACTIONS

    // shown as pressed until the computer answers
    let pending = ""
    function press(channel: string, id: string, data: any = id) {
        pending = id
        send(channel, data)
        setTimeout(() => (pending = pending === id ? "" : pending), 1500)
    }

    const pressClip = (id: string) => press("VISUALS_CLIP", id, { id, layer: selected })

    // LAYERS

    const RANGE_NAMES: { [key in LayerRange]: string } = { opacity: "Strength", brightness: "Brightness", speed: "Speed", blur: "Blur", hue: "Shift colours", zoom: "Zoom" }
    const ranges = Object.keys(LAYER_RANGES) as LayerRange[]
    const layerIndexes = Array.from({ length: LAYERS }, (_, i) => i)
    let selected = 0

    // the computer answers a bit later, so the sliders would jump back while they're moved
    let changed: { layer: number; settings: VisualLayerSettings; at: number } | null = null
    let sendTimeout: any = null
    function change(settings: VisualLayerSettings) {
        const index = selected
        changed = { layer: index, settings: { ...(changed?.layer === index ? changed.settings : {}), ...settings }, at: Date.now() }
        if (sendTimeout) return
        sendTimeout = setTimeout(() => {
            sendTimeout = null
            if (changed) send("VISUALS_LAYER", { layer: changed.layer, settings: changed.settings })
        }, 50)
        setTimeout(forgetChange, 700)
    }
    function forgetChange() {
        if (changed && Date.now() - changed.at >= 650) changed = null
        else if (changed) setTimeout(forgetChange, 300)
    }
    function selectLayer(index: number) {
        // don't lose the last change
        if (changed && sendTimeout) send("VISUALS_LAYER", { layer: changed.layer, settings: changed.settings })
        clearTimeout(sendTimeout)
        sendTimeout = changed = null
        selected = index
    }

    $: layers = state?.layers || []
    $: current = layers[selected] ? { ...layers[selected]!, ...(changed?.layer === selected ? changed.settings : {}) } : null
    $: liveClips = layers.map((a) => a?.clipId || "")
    $: lowest = layers.find((a) => a)
    $: disabled = status !== "ready" || !!state?.locked
    $: liveName = !lowest ? "" : state?.moods.find((a) => a.id === state?.liveMood)?.name || layers.flatMap((a) => a?.name || []).join(" + ")
</script>

{#if state && status !== "password"}
    <div class="app" class:offline={status !== "ready"}>
        <aside>
            <div class="picture" data-testid="picture">
                {#if picture}
                    <img src={picture} alt="On the screens now" />
                {:else if lowest && thumbnails[lowest.clipId]}
                    <img src={thumbnails[lowest.clipId]} alt="" />
                {/if}
            </div>
            <p class="now">
                {#if status !== "ready"}Reconnecting to the computer…
                {:else if state.locked}The screens are locked on the computer
                {:else if lowest}<span class="dot" />{liveName}
                {:else}No visuals playing{/if}
            </p>

            <div class="layers" data-testid="layers">
                <div class="tabs">
                    {#each layerIndexes as index}
                        <button class="tab" class:active={selected === index} aria-pressed={selected === index} on:click={() => selectLayer(index)}>
                            {#if layers[index]}
                                {#if thumbnails[layers[index]?.clipId || ""]}<img src={thumbnails[layers[index]?.clipId || ""]} alt="" />{/if}
                            {/if}
                            <span>Layer {index + 1}</span>
                        </button>
                    {/each}
                </div>
                {#if current}
                    <div class="sliders">
                        {#each ranges as key}
                            <label>
                                <span>{RANGE_NAMES[key]}</span>
                                <input type="range" min={LAYER_RANGES[key][0]} max={LAYER_RANGES[key][1]} step={key === "hue" ? 1 : 0.01} value={current[key] ?? LAYER_RANGES[key][2]} disabled={disabled || (key === "hue" && !!current.tint)} on:input={(e) => change({ [key]: Number(e.currentTarget.value) })} />
                            </label>
                        {/each}
                    </div>
                    <div class="tints">
                        {#each ["", ...TINTS] as tint}
                            <button class="tint" class:none={!tint} class:bw={tint === "#ffffff"} class:active={(current.tint || "") === tint} style={tint && tint !== "#ffffff" ? `background-color: ${tint};` : ""} aria-label={tint === "" ? "Original colours" : tint === "#ffffff" ? "Black and white" : tint} {disabled} on:click={() => change({ tint })} />
                        {/each}
                    </div>
                    <div class="actions">
                        <button {disabled} on:click={() => change({ hidden: !current?.hidden })}>{current.hidden ? "Show" : "Hide"}</button>
                        <button {disabled} on:click={() => send("VISUALS_REMOVE_LAYER", selected)}>Empty</button>
                    </div>
                {:else}
                    <p class="hint">Tap a clip to put it in layer {selected + 1}.</p>
                {/if}
            </div>

            <button class="fade" disabled={disabled || !state.playing} on:click={() => press("VISUALS_FADE_OUT", "fade")}>Fade visuals out</button>
        </aside>

        <main>
            <div class="moods">
                {#each state.moods as mood (mood.id)}
                    <button class="mood" class:live={state.liveMood === mood.id} class:pending={pending === mood.id} style="--color: {mood.color};" {disabled} on:click={() => press("VISUALS_MOOD", mood.id)}>
                        {#if thumbnails[mood.clipId]}<img src={thumbnails[mood.clipId]} alt="" />{/if}
                        <span>{mood.name || "—"}</span>
                    </button>
                {:else}
                    <p class="empty">No moods yet. On the computer, open Visuals and press "Set up moods".</p>
                {/each}
            </div>

            {#if state.effects.length}
                <section>
                    <h2>Effects on top</h2>
                    <div class="clips effects">
                        {#each state.effects as effect (effect.id)}
                            <button class="clip" class:live={liveClips.includes(effect.id)} class:pending={pending === effect.id} {disabled} on:click={() => pressClip(effect.id)}>
                                <div>
                                    {#if thumbnails[effect.id]}<img src={thumbnails[effect.id]} alt="" />{/if}
                                </div>
                                <span>{effect.name}</span>
                            </button>
                        {/each}
                    </div>
                </section>
            {/if}

            {#if state.clips.length}
                <section>
                    <h2>Clips</h2>
                    <div class="clips">
                        {#each state.clips as clip (clip.id)}
                            <button class="clip" class:live={liveClips.includes(clip.id)} class:pending={pending === clip.id} {disabled} on:click={() => pressClip(clip.id)}>
                                <div>
                                    {#if thumbnails[clip.id]}<img src={thumbnails[clip.id]} alt="" />{/if}
                                </div>
                                <span>{clip.name}</span>
                            </button>
                        {/each}
                    </div>
                </section>
            {/if}
        </main>
    </div>
{:else if status === "password"}
    <form on:submit|preventDefault={() => access(password.trim())}>
        <img src="icon.png" alt="" />
        <h1>Visuals</h1>
        <label for="password">Password</label>
        <input id="password" type="password" inputmode="numeric" autocomplete="current-password" bind:value={password} />
        <p class="error" role="alert">{error}</p>
        <button disabled={!password.trim() || waiting}>Connect</button>
        <p class="hint">It's on the computer: Visuals, then "iPad & phone".</p>
    </form>
{:else}
    <p class="connecting">Connecting to the computer…</p>
{/if}

<style>
    :global(*) {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
    }
    :global(html),
    :global(body) {
        height: 100%;
    }
    :global(body) {
        overflow: hidden;
        color: white;
        background-color: #1e1e1e;
        font-family: system-ui, sans-serif;
        touch-action: manipulation;
    }

    button {
        font: inherit;
        color: inherit;
        border: none;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .app {
        display: grid;
        grid-template-columns: minmax(230px, 30%) 1fr;
        height: 100%;
        padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    }

    aside {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 16px;
        background-color: #292929;
        overflow-y: auto;
    }
    .picture {
        aspect-ratio: 16 / 9;
        overflow: hidden;
        background-color: black;
        border-radius: 8px;
    }
    .picture img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
    }
    .now {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 1.15rem;
        font-weight: 600;
    }
    .offline .now {
        color: #ffb84d;
    }
    .dot {
        flex-shrink: 0;
        width: 12px;
        height: 12px;
        background-color: #ff8a1f;
        border-radius: 50%;
    }
    .layers {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .tabs,
    .actions {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
    }
    .actions {
        grid-template-columns: 1fr 1fr;
    }
    .actions button {
        min-height: 44px;
        font-weight: 600;
        background-color: #444;
        border-radius: 8px;
    }
    .tab {
        position: relative;
        min-height: 52px;
        overflow: hidden;
        font-size: 0.95rem;
        font-weight: 700;
        background-color: #1a1a1a;
        border: 3px solid transparent;
        border-radius: 8px;
    }
    .tab.active {
        border-color: #1f6feb;
    }
    .tab img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        filter: brightness(0.5);
    }
    .tab span {
        position: relative;
        text-shadow: 0 1px 4px black;
    }
    .sliders {
        display: grid;
        gap: 4px 20px;
    }
    label {
        display: grid;
        grid-template-columns: 7em 1fr;
        align-items: center;
        gap: 8px;
        font-size: 0.95rem;
    }
    label input {
        width: 100%;
        min-width: 0;
        height: 34px;
        accent-color: #1f6feb;
    }
    .tints {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
        gap: 8px;
    }
    .tint {
        height: 34px;
        border-radius: 8px;
    }
    .tint.none {
        background: linear-gradient(90deg, #e5534b, #d4a72c, #2da44e, #1f6feb, #8957e5);
    }
    .tint.bw {
        background: linear-gradient(90deg, black 50%, white 50%);
        border: 1px solid white;
    }
    .tint.active {
        outline: 3px solid white;
        outline-offset: 1px;
    }

    .fade {
        flex-shrink: 0;
        min-height: 72px;
        margin-top: auto;
        font-size: 1.2rem;
        font-weight: 700;
        background-color: #444;
        border-radius: 12px;
    }

    main {
        min-height: 0;
        padding: 16px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
    }

    .moods {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 14px;
    }
    .mood {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 130px;
        overflow: hidden;
        background-color: #333;
        border-bottom: 8px solid var(--color);
        border-radius: 14px;
    }
    .mood img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        filter: brightness(0.6);
    }
    .mood span {
        position: relative;
        padding: 0 10px;
        font-size: 1.6rem;
        font-weight: 700;
        text-shadow: 0 1px 5px black;
    }

    .live {
        outline: 4px solid #ff8a1f;
        outline-offset: 2px;
    }
    .pending {
        opacity: 0.7;
    }

    h2 {
        padding: 22px 0 10px;
        font-size: 1.1rem;
    }
    .clips {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 14px;
        padding-bottom: 6px;
    }
    .effects {
        grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    }
    .clip {
        overflow: hidden;
        text-align: start;
        background-color: #333;
        border-radius: 10px;
    }
    .clip div {
        aspect-ratio: 16 / 9;
        background-color: black;
    }
    .clip img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .clip span {
        display: block;
        padding: 8px 10px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .empty {
        grid-column: 1 / -1;
        padding: 30px 10px;
        line-height: 1.5;
        text-align: center;
    }

    form,
    .connecting {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        height: 100%;
        padding: 20px;
    }
    form img {
        width: 84px;
        border-radius: 18px;
    }
    form input {
        width: min(280px, 100%);
        padding: 14px;
        font: inherit;
        font-size: 1.3rem;
        color: white;
        text-align: center;
        background-color: #333;
        border: 1px solid #666;
        border-radius: 10px;
        user-select: text;
        -webkit-user-select: text;
    }
    form button {
        width: min(280px, 100%);
        min-height: 54px;
        font-weight: 700;
        background-color: #1f6feb;
        border-radius: 10px;
    }
    .error {
        min-height: 1.3em;
        color: #ff9c9c;
    }
    .hint {
        text-align: center;
    }

    /* iPad held upright */
    @media (max-width: 900px) and (orientation: portrait) {
        .app {
            grid-template-columns: 1fr;
            grid-template-rows: auto 1fr;
        }
        aside {
            display: grid;
            grid-template-columns: 45% 1fr;
            gap: 10px 16px;
        }
        .picture {
            grid-row: 1 / 3;
        }
        .fade {
            grid-area: 2 / 2;
            align-self: end;
        }
        .layers {
            grid-column: 1 / -1;
        }
        .sliders {
            grid-template-columns: 1fr 1fr;
        }
    }

    /* phone: the moods and the fade button, nothing else to hit by mistake */
    @media (max-width: 600px), (max-height: 500px) {
        section,
        .layers {
            display: none;
        }
        .moods {
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        }
        .mood {
            min-height: 104px;
        }
        .mood span {
            font-size: 1.3rem;
        }
        .fade {
            min-height: 56px;
            font-size: 1rem;
        }
    }
</style>
