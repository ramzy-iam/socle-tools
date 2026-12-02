import { create } from 'zustand'
import {
  api,
  type Assistant,
  type AssistantActivityEntry,
  type AssistantPermissions,
  type ConfirmationRequest,
  type McpSettings,
} from '../api/api'

const expiryTimers = new Map<string, ReturnType<typeof setTimeout>>()

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000

interface AssistantsState {
  settings: McpSettings
  assistants: Assistant[]
  kinds: string[]
  activity: AssistantActivityEntry[]
  pending: ConfirmationRequest[]
  load(): Promise<void>
  setEnabled(enabled: boolean): Promise<void>
  connect(assistantId: string): Promise<void>
  disconnect(assistantId: string): Promise<void>
  savePermissions(assistantId: string, permissions: AssistantPermissions): Promise<void>
  addFolder(path: string): Promise<void>
  removeFolder(path: string): Promise<void>
  clearActivity(): Promise<void>
  receive(request: ConfirmationRequest): void
  answer(requestId: string, allow: boolean, alwaysAllow: boolean): Promise<void>
  reset(): void
}

export const useAssistantsStore = create<AssistantsState>((set, get) => ({
  settings: { enabled: false, allowedFolders: [] },
  assistants: [],
  kinds: [],
  activity: [],
  pending: [],

  async load() {
    const [settings, assistants, kinds, activity] = await Promise.all([
      api.get_mcp_settings(),
      api.list_assistants(),
      api.list_permission_kinds(),
      api.list_assistant_activity(),
    ])
    set({ settings, assistants, kinds, activity: recentActivity(activity) })
  },

  async setEnabled(enabled) {
    set({ settings: { ...get().settings, enabled } })
    await api.set_mcp_enabled(enabled)
  },

  async connect(assistantId) {
    const assistant = await api.connect_assistant(assistantId)
    set({ assistants: replaceAssistant(get().assistants, assistant) })
  },

  async disconnect(assistantId) {
    const assistant = await api.disconnect_assistant(assistantId)
    set({ assistants: replaceAssistant(get().assistants, assistant) })
  },

  async savePermissions(assistantId, permissions) {
    const assistant = await api.set_assistant_permissions(assistantId, permissions)
    set({ assistants: replaceAssistant(get().assistants, assistant) })
  },

  async addFolder(path) {
    set({ settings: await api.add_allowed_folder(path) })
  },

  async removeFolder(path) {
    set({ settings: await api.remove_allowed_folder(path) })
  },

  async clearActivity() {
    await api.clear_assistant_activity()
    set({ activity: [] })
  },

  receive(request) {
    clearExpiry(request.id)
    set({ pending: [...get().pending.filter((item) => item.id !== request.id), request] })

    const remaining = new Date(request.expiresAt).getTime() - Date.now()
    const timer = setTimeout(
      () => {
        expiryTimers.delete(request.id)
        void get().answer(request.id, false, false)
      },
      Math.max(0, remaining),
    )
    expiryTimers.set(request.id, timer)
  },

  async answer(requestId, allow, alwaysAllow) {
    clearExpiry(requestId)
    set({ pending: get().pending.filter((request) => request.id !== requestId) })
    await api.answer_confirmation(requestId, allow, alwaysAllow)
    const [assistants, activity] = await Promise.all([api.list_assistants(), api.list_assistant_activity()])
    set({ assistants, activity: recentActivity(activity) })
  },

  reset() {
    expiryTimers.forEach((timer) => {
      clearTimeout(timer)
    })
    expiryTimers.clear()
    set({
      settings: { enabled: false, allowedFolders: [] },
      assistants: [],
      kinds: [],
      activity: [],
      pending: [],
    })
  },
}))

function clearExpiry(requestId: string): void {
  const timer = expiryTimers.get(requestId)
  if (timer !== undefined) {
    clearTimeout(timer)
    expiryTimers.delete(requestId)
  }
}

function replaceAssistant(assistants: Assistant[], next: Assistant): Assistant[] {
  return assistants.map((assistant) => (assistant.id === next.id ? next : assistant))
}

function recentActivity(entries: AssistantActivityEntry[]): AssistantActivityEntry[] {
  const cutoff = Date.now() - RETENTION_MS
  return entries.filter((entry) => new Date(entry.at).getTime() >= cutoff)
}
