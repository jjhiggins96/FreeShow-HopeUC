<script lang="ts">
    import { onDestroy } from "svelte"
    import { io } from "socket.io-client"
    import type { VisualClipSettings } from "../../types/Visuals"
    import type { VisualsRemoteState } from "../../types/VisualsRemote"
    import { CLIP_RANGES, TINTS, type ClipRange } from "../../frontend/components/visuals/visualsHelper"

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
            const ids = [...data.moods.map((a) => a.clipId), ...Object.keys(data.clips)]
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

    // GRID

    let selectedId = ""
    $: layers = [...(state?.layers || [])].reverse()
    $: selected = layers.some((a) => a.id === selectedId) ? selectedId : state?.layers[0]?.id || ""
    $: liveCell = state?.live.layers[selected]
    $: current = getCurrent(state, selected, changed)

    function clickCell(layerId: string, columnId: string) {
        selectedId = layerId
        press("VISUALS_CELL", layerId + columnId, { layerId, columnId })
    }

    // SLIDERS

    const RANGE_NAMES: { [key in ClipRange]: string } = { brightness: "Brightness", speed: "Speed", blur: "Blur", hue: "Shift colours", zoom: "Scale", rotation: "Rotation", x: "Position X", y: "Position Y" }
    const ranges: ClipRange[] = ["brightness", "speed", "blur", "hue", "zoom", "rotation"]

    // the computer answers a bit later, so the sliders would jump back while they're moved
    type Change = { channel: string; ids: { layerId: string; columnId?: string }; settings: VisualClipSettings & { opacity?: number }; at: number; timeout: any }
    let changed: { [key: string]: Change } = {}
    function change(channel: string, ids: Change["ids"], settings: Change["settings"]) {
        const key = channel + ids.layerId + (ids.columnId || "")
        const previous = changed[key]
        const timeout =
            previous?.timeout ||
            setTimeout(() => {
                const latest = changed[key]
                latest.timeout = null
                send(channel, { ...latest.ids, settings: latest.settings })
            }, 50)
        changed = { ...changed, [key]: { channel, ids, settings: { ...previous?.settings, ...settings }, at: Date.now(), timeout } }
    }
    const forget = setInterval(() => {
        const recent = Object.entries(changed).filter(([_, a]) => a.timeout || Date.now() - a.at < 700)
        if (recent.length !== Object.keys(changed).length) changed = Object.fromEntries(recent)
    }, 300)
    onDestroy(() => clearInterval(forget))

    const getOpacity = (layer: VisualsRemoteState["layers"][number], all: typeof changed) => all["VISUALS_LAYER" + layer.id]?.settings.opacity ?? layer.opacity ?? 1
    function getCurrent(state: VisualsRemoteState | null, layerId: string, all: typeof changed) {
        const live = state?.live.layers[layerId]
        const cell = state?.columns.find((a) => a.id === live?.columnId)?.cells[layerId]
        return live && cell ? { ...cell, ...all["VISUALS_CLIP" + layerId + live.columnId]?.settings } : null
    }
    $: master = changed["VISUALS_MASTERmaster"]?.settings.opacity ?? state?.master ?? 1

    // PAGES

    const VIEW_KEY = "visuals_view"
    const views = [
        { id: "clips", name: "Moods and clips" },
        { id: "faders", name: "Faders" }
    ]
    let view = localStorage.getItem(VIEW_KEY) === "faders" ? "faders" : "clips"
    function openView(id: string) {
        view = id
        localStorage.setItem(VIEW_KEY, id)
    }

    const changeClip = (settings: VisualClipSettings) => liveCell && change("VISUALS_CLIP", { layerId: selected, columnId: liveCell.columnId }, settings)

    $: disabled = status !== "ready" || !!state?.locked
    $: liveClips = (state?.layers || []).flatMap((a) => state?.live.layers[a.id]?.clipId || [])
    $: liveName = !liveClips.length ? "" : state?.moods.find((a) => a.id === state?.live.moodId)?.name || liveClips.flatMap((id) => state?.clips[id] || []).join(" + ")
</script>

{#if state && status !== "password"}
    <div class="app" class:offline={status !== "ready"}>
        <aside>
            <div class="picture" data-testid="picture">
                {#if picture}
                    <img src={picture} alt="On the screens now" />
                {:else if thumbnails[liveClips[0]]}
                    <img src={thumbnails[liveClips[0]]} alt="" />
                {/if}
            </div>
            <p class="now">
                {#if status !== "ready"}Reconnecting to the computer…
                {:else if state.locked}The screens are locked on the computer
                {:else if state.black}<span class="dot" />The visuals are black
                {:else if liveClips.length}<span class="dot" />{liveName}
                {:else}No visuals playing{/if}
            </p>

            <div class="settings" data-testid="settings">
                {#if current}
                    <h2>{state.clips[current.clipId] || ""}</h2>
                    <div class="sliders">
                        {#each ranges as key}
                            <label>
                                <span>{RANGE_NAMES[key]}</span>
                                <input type="range" min={CLIP_RANGES[key][0]} max={CLIP_RANGES[key][1]} step={key === "hue" || key === "rotation" ? 1 : 0.01} value={current[key] ?? CLIP_RANGES[key][2]} disabled={disabled || (key === "hue" && !!current.tint)} on:input={(e) => changeClip({ [key]: Number(e.currentTarget.value) })} />
                            </label>
                        {/each}
                    </div>
                    <div class="tints">
                        {#each ["", ...TINTS] as tint}
                            <button class="tint" class:none={!tint} class:bw={tint === "#ffffff"} class:active={(current.tint || "") === tint} style={tint && tint !== "#ffffff" ? `background-color: ${tint};` : ""} aria-label={tint === "" ? "Original colours" : tint === "#ffffff" ? "Black and white" : tint} {disabled} on:click={() => changeClip({ tint })} />
                        {/each}
                    </div>
                {/if}
            </div>

            <div class="black">
                {#each [["fade", "Fade to black"], ["cut", "Blackout"]] as [id, name]}
                    <button class:on={state.black === id} aria-pressed={state.black === id} disabled={disabled || (!state.playing && !state.black)} on:click={() => send("VISUALS_BLACK", id)}>{name}</button>
                {/each}
            </div>
            <button class="fade" disabled={disabled || !state.playing} on:click={() => press("VISUALS_FADE_OUT", "fade")}>Fade visuals out</button>
        </aside>

        <main class:showFaders={view === "faders"}>
            {#if state.columns.length}
                <div class="views">
                    {#each views as { id, name }}
                        <button class:active={view === id} aria-pressed={view === id} on:click={() => openView(id)}>{name}</button>
                    {/each}
                </div>
            {/if}

            <div class="moods">
                {#each state.moods as mood (mood.id)}
                    <button class="mood" class:live={state.live.moodId === mood.id} class:pending={pending === mood.id} style="--color: {mood.color};" {disabled} on:click={() => press("VISUALS_MOOD", mood.id)}>
                        {#if thumbnails[mood.clipId]}<img src={thumbnails[mood.clipId]} alt="" />{/if}
                        <span>{mood.name || "—"}</span>
                    </button>
                {:else}
                    <p class="empty">No moods yet. On the computer, open Visuals and put clips in the grid.</p>
                {/each}
            </div>

            {#if view === "faders"}
                <section class="faders" data-testid="faders">
                    <div class="channels">
                        {#each state.layers as layer (layer.id)}
                            {@const live = state?.live.layers[layer.id]}
                            {@const value = getOpacity(layer, changed)}
                            <div class="channel">
                                <p>{layer.name}</p>
                                <div class="channelPicture" class:playing={!!live}>
                                    {#if live && thumbnails[live.clipId]}<img src={thumbnails[live.clipId]} alt={state.clips[live.clipId] || ""} />{/if}
                                </div>
                                <div class="channelControls">
                                    <div>
                                        <button class="solo" class:on={layer.solo} aria-pressed={!!layer.solo} {disabled} on:click={() => send("VISUALS_LAYER", { layerId: layer.id, settings: { solo: !layer.solo } })}>Solo</button>
                                        <button class="hide" class:on={layer.hidden} aria-pressed={!!layer.hidden} {disabled} on:click={() => send("VISUALS_LAYER", { layerId: layer.id, settings: { hidden: !layer.hidden } })}>Hide</button>
                                        <button disabled={disabled || !live} on:click={() => send("VISUALS_CLEAR_LAYER", layer.id)}>Clear</button>
                                    </div>
                                    <div class="rail" style="--value: {value};"><input type="range" min="0" max="1" step="0.01" aria-label="{layer.name} fader" {value} {disabled} on:input={(e) => change("VISUALS_LAYER", { layerId: layer.id }, { opacity: Number(e.currentTarget.value) })} /></div>
                                </div>
                            </div>
                        {/each}
                        <div class="channel master">
                            <p>Master</p>
                            <div class="channelControls">
                                <div class="rail" style="--value: {master};"><input type="range" min="0" max="1" step="0.01" aria-label="Master fader" value={master} {disabled} on:input={(e) => change("VISUALS_MASTER", { layerId: "master" }, { opacity: Number(e.currentTarget.value) })} /></div>
                            </div>
                        </div>
                    </div>
                    <div class="columnButtons">
                        {#each state.columns as column (column.id)}
                            <button class:on={state.live.moodId === column.id} class:pending={pending === column.id} style={column.color ? `box-shadow: inset 5px 0 0 ${column.color};` : ""} {disabled} on:click={() => press("VISUALS_COLUMN", column.id)}>
                                <span class="number">{column.number}</span>
                                <span class="columnName">{column.label}</span>
                            </button>
                        {/each}
                    </div>
                </section>
            {:else if state.columns.length}
                <section class="grid" data-testid="grid">
                    {#each layers as layer (layer.id)}
                        {@const live = state?.live.layers[layer.id]}
                        <div class="row">
                            <div class="strip" class:selected={selected === layer.id}>
                                <button class="layerName" on:click={() => (selectedId = layer.id)}>{layer.name}</button>
                                <button class="small" disabled={disabled || !live} on:click={() => send("VISUALS_CLEAR_LAYER", layer.id)}>Clear</button>
                                <button class="small" class:on={layer.hidden} aria-pressed={!!layer.hidden} {disabled} on:click={() => send("VISUALS_LAYER", { layerId: layer.id, settings: { hidden: !layer.hidden } })}>Hide</button>
                                <div class="fader"><input type="range" min="0" max="1" step="0.01" aria-label="{layer.name} fader" value={getOpacity(layer, changed)} {disabled} on:input={(e) => change("VISUALS_LAYER", { layerId: layer.id }, { opacity: Number(e.currentTarget.value) })} /></div>
                            </div>
                            {#each state.columns as column (column.id)}
                                {@const clipId = column.cells[layer.id]?.clipId}
                                {#if clipId}
                                    <button class="clip" class:live={live?.columnId === column.id && live.clipId === clipId} class:pending={pending === layer.id + column.id} {disabled} on:click={() => clickCell(layer.id, column.id)}>
                                        <div>
                                            {#if thumbnails[clipId]}<img src={thumbnails[clipId]} alt="" />{/if}
                                        </div>
                                        <span>{state.clips[clipId]}</span>
                                    </button>
                                {:else}
                                    <div class="clip emptyCell" />
                                {/if}
                            {/each}
                        </div>
                    {/each}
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
    .settings {
        display: flex;
        flex-direction: column;
        gap: 12px;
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
        font-size: 1.2rem;
        font-weight: 700;
        background-color: #444;
        border-radius: 12px;
    }

    .black {
        flex-shrink: 0;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: auto;
    }
    .black button {
        min-height: 56px;
        font-weight: 700;
        background-color: #444;
        border-radius: 12px;
    }
    .black button.on {
        color: black;
        background-color: #ff8a1f;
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
        outline-offset: -1px;
    }
    .pending {
        opacity: 0.7;
    }

    h2 {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 1.1rem;
    }

    .grid {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 22px -16px 0 0;
        padding: 0 16px 8px 0;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
    }
    .row {
        display: flex;
        gap: 8px;
        width: max-content;
    }
    .strip {
        position: sticky;
        left: 0;
        z-index: 1;
        display: grid;
        grid-template-columns: 82px 44px;
        grid-template-rows: repeat(3, 1fr);
        gap: 4px;
        width: 138px;
        height: 112px;
        padding: 4px;
        background-color: #292929;
        border: 2px solid transparent;
        border-radius: 10px;
    }
    .strip.selected {
        border-color: #1f6feb;
    }
    .layerName {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 700;
        text-align: start;
        background: none;
    }
    .small {
        font-size: 0.9rem;
        background-color: #444;
        border-radius: 6px;
    }
    .small.on {
        color: black;
        background-color: #ff8a1f;
    }
    .fader {
        grid-area: 1 / 2 / 4 / 3;
        display: flex;
        justify-content: center;
        background-color: #1e1e1e;
        border-radius: 6px;
    }
    .fader input {
        writing-mode: vertical-lr;
        direction: rtl;
        width: 40px;
        height: 100%;
        accent-color: #1f6feb;
        touch-action: none;
    }
    .clip {
        flex-shrink: 0;
        width: 142px;
        height: 112px;
        padding: 0;
        overflow: hidden;
        text-align: start;
        background-color: #333;
        border-radius: 10px;
    }
    .emptyCell {
        background-color: #262626;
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
        padding: 6px 10px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    /* FADERS */

    .views {
        display: flex;
        gap: 4px;
        width: max-content;
        margin-bottom: 14px;
        padding: 4px;
        background-color: #292929;
        border-radius: 12px;
    }
    .views button {
        min-height: 44px;
        padding: 0 20px;
        font-weight: 700;
        background: none;
        border-radius: 9px;
    }
    .views button.active {
        background-color: #1f6feb;
    }
    .showFaders .moods {
        display: none;
    }

    .faders {
        --line: rgb(255 255 255 / 0.1);
        flex-shrink: 0;
        overflow: hidden;
        background-color: #171717;
        border: 1px solid var(--line);
        border-radius: 12px;
    }
    .channels {
        display: flex;
        overflow-x: auto;
        border-bottom: 1px solid var(--line);
    }
    .channel {
        flex: 1 0 122px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
        border-right: 1px solid var(--line);
    }
    .channel:last-child {
        border-right: none;
    }
    .channel.master {
        background-color: #202020;
    }
    .channel p {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.95rem;
        font-weight: 600;
        text-align: center;
    }
    .channelPicture {
        aspect-ratio: 16 / 9;
        overflow: hidden;
        background-color: black;
        border-radius: 5px;
        box-shadow: 0 0 0 1px var(--line);
    }
    .channelPicture.playing {
        box-shadow: 0 0 0 2px #ff8a1f;
    }
    .channelPicture img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .channelControls {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        min-height: 240px;
    }
    .channelControls > div:not(.rail) {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .channelControls button {
        min-width: 46px;
        height: 46px;
        padding: 0 6px;
        font-size: 0.9rem;
        font-weight: 600;
        background-color: #2b2b2b;
        border: 1px solid var(--line);
        border-radius: 6px;
    }
    .rail {
        --cap: 48px;
        position: relative;
        align-self: stretch;
        flex: 0 0 62px;
    }
    /* the scale: every 10%, as far as the middle of the cap goes */
    .rail::before {
        content: "";
        position: absolute;
        inset: calc(var(--cap) / 2) 2px;
        background: repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.28) 0 1px, transparent 1px calc((100% - 1px) / 10));
        -webkit-mask: linear-gradient(to right, black 9px, transparent 9px calc(100% - 9px), black calc(100% - 9px));
        mask: linear-gradient(to right, black 9px, transparent 9px calc(100% - 9px), black calc(100% - 9px));
    }
    .rail input {
        appearance: none;
        -webkit-appearance: none;
        writing-mode: vertical-lr;
        direction: rtl;
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(to top, var(--fill, #1f6feb) calc(var(--cap) / 2 + var(--value) * (100% - var(--cap))), black 0) center / 5px 100% no-repeat;
        touch-action: none;
    }
    .master .rail {
        --fill: white;
    }
    .rail input::-webkit-slider-thumb {
        appearance: none;
        -webkit-appearance: none;
        width: 36px;
        height: var(--cap);
        background:
            linear-gradient(white, white) center / 100% 2px no-repeat,
            linear-gradient(to bottom, #858585, #5c5c5c 12%, #474747 48%, #3a3a3a 52%, #4d4d4d 90%, #2c2c2c);
        border: 1px solid black;
        border-radius: 5px;
        box-shadow: 0 3px 7px rgb(0 0 0 / 0.6);
    }
    .columnButtons {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 8px;
        padding: 12px;
    }
    .columnButtons button {
        display: flex;
        align-items: center;
        gap: 10px;
        height: 54px;
        padding: 0 10px 0 0;
        font-size: 0.95rem;
        font-weight: 600;
        text-align: start;
        background-color: #2b2b2b;
        border: 1px solid var(--line);
        border-radius: 6px;
    }
    .number {
        flex-shrink: 0;
        width: 42px;
        padding-left: 4px;
        font-size: 0.95rem;
        text-align: center;
        font-variant-numeric: tabular-nums;
        border-right: 1px solid var(--line);
    }
    .columnName {
        font-size: 0.9em;
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .faders button.on {
        color: black;
        background-color: #ff8a1f;
    }
    /* like on a mixing desk */
    .faders button.solo.on {
        background-color: #ffcc33;
    }
    .faders button.hide.on {
        color: white;
        background-color: #d93a3a;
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
            grid-row: 1 / 4;
        }
        .fade {
            grid-area: 3 / 2;
        }
        .black {
            grid-area: 2 / 2;
        }
        .settings {
            grid-column: 1 / -1;
        }
        .sliders {
            grid-template-columns: 1fr 1fr;
        }
    }

    /* phone: the moods and the fade button, nothing else to hit by mistake */
    @media (max-width: 600px), (max-height: 500px) {
        .grid,
        .faders,
        .views,
        .black,
        .settings {
            display: none;
        }
        .moods,
        .showFaders .moods {
            display: grid;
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
