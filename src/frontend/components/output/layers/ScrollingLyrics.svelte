<script lang="ts">
    import { onDestroy } from "svelte"
    import LyricsColumn from "../lyrics/LyricsColumn.svelte"
    import type { LyricsView } from "../lyrics/scrollingLyrics"

    // Always there, and keeps track of the songs itself: one fades out while the next one fades in.

    export let view: LyricsView | null
    /** milliseconds */
    export let duration = 500

    type Song = { key: number; view: LyricsView; leaving: boolean }
    let songs: Song[] = []
    let keys = 0

    let timeouts = new Set<NodeJS.Timeout>()
    onDestroy(() => timeouts.forEach(clearTimeout))

    let previous = ""
    $: update(view)
    function update(newView: LyricsView | null) {
        // the shows are updated a lot
        const newString = JSON.stringify(newView)
        if (newString === previous) return
        previous = newString

        const active = songs.find((a) => !a.leaving)
        if (newView && active?.view.id === newView.id) {
            songs = songs.map((a) => (a === active ? { ...a, view: newView } : a))
            return
        }

        if (active) {
            songs = songs.map((a) => ({ ...a, leaving: true }))
            const timeout = setTimeout(() => {
                timeouts.delete(timeout)
                songs = songs.filter((a) => a.key !== active.key)
            }, duration + 50)
            timeouts.add(timeout)
        }
        if (newView) songs = [...songs, { key: ++keys, view: newView, leaving: false }]
    }
</script>

{#each songs as song (song.key)}
    <LyricsColumn view={song.view} visible={!song.leaving} {duration} />
{/each}
