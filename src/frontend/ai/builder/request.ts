import { get, writable } from "svelte/store"
import { uid } from "uid"
import type { AIProviderId } from "../../../types/ai/Ai"
import { Main } from "../../../types/IPC/Main"
import { requestMain } from "../../IPC/main"
import { ai } from "../../stores"
import { getSongTitles } from "./createDraft"
import { DRAFT_SCHEMA, getPrompt, getSystemPrompt, parseDraft, type BuilderMode, type Draft } from "./draft"

export const BUILDER_PROVIDERS: { id: AIProviderId; name: string; company: string; model: string; keyUrl: string }[] = [
    { id: "anthropic", name: "Claude", company: "Anthropic", model: "claude-opus-5-6", keyUrl: "https://platform.claude.com/settings/keys" },
    { id: "openai", name: "ChatGPT", company: "OpenAI", model: "gpt-6.2-sol", keyUrl: "https://platform.openai.com/api-keys" },
    { id: "google", name: "Gemini", company: "Google", model: "gemini-3.8-flash", keyUrl: "https://aistudio.google.com/apikey" }
]

export const getBuilderProvider = (id: string | undefined) => BUILDER_PROVIDERS.find((a) => a.id === id) || null

// kept while the popup is closed, so nothing is lost by closing it (but not saved to disk)
interface BuilderState {
    mode: BuilderMode
    notes: string
    draft: Draft | null
    loading: boolean
    error: string
}
export const builderState = writable<BuilderState>({ mode: "service", notes: "", draft: null, loading: false, error: "" })

const TIMEOUT = 180_000

let currentRequest = ""
export async function requestDraft(change = "") {
    const { mode, notes, draft } = get(builderState)
    const provider = getBuilderProvider(get(ai).llm?.provider)
    if (!provider) return

    const requestId = (currentRequest = uid())
    builderState.update((a) => ({ ...a, loading: true, error: "" }))

    const options = {
        systemPrompt: getSystemPrompt(mode),
        prompt: getPrompt(notes, mode === "service" ? getSongTitles() : [], change && draft ? { draft, change } : null),
        jsonSchema: DRAFT_SCHEMA,
        temperature: 1,
        maxTokens: 16000,
        timeout: TIMEOUT
    }
    const response = await requestMain(Main.AI_LLM_COMPLETE, { providerId: provider.id, model: get(ai).llm?.model || provider.model, options }, undefined, TIMEOUT + 5000)

    // cancelled, or started over
    if (requestId !== currentRequest) return

    const newDraft = response?.text ? parseDraft(response.text, () => uid(5)) : null
    const error = newDraft ? "" : response?.error || (response ? "ai_builder.error_empty" : "ai_builder.error_timeout")
    builderState.update((a) => ({ ...a, loading: false, error, draft: newDraft || a.draft }))
}

export function cancelRequest() {
    currentRequest = ""
    builderState.update((a) => ({ ...a, loading: false }))
}

export function resetBuilder() {
    currentRequest = ""
    builderState.update((a) => ({ mode: a.mode, notes: "", draft: null, loading: false, error: "" }))
}
