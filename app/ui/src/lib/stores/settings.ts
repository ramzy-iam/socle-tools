import { create } from 'zustand'
import { api, type Settings, type SettingsChanges, type Theme } from '../api/api'

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  language: null,
  systemLanguage: null,
  sidebarCollapsed: false,
  outputFolder: null,
  welcomeSeen: false,
  downloadReminderSeen: false,
  dismissedUpdateVersion: null,
}

interface SettingsState {
  settings: Settings
  hydrated: boolean
  /** The code of the last refused save; null until a save fails. */
  saveError: string | null
  update(changes: SettingsChanges): void
  hydrate(settings: Settings): void
  setTheme(theme: Theme): void
  setLanguage(language: string | null): void
  toggleSidebar(): void
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  hydrated: false,
  saveError: null,
  update(changes) {
    const current = get().settings
    const applied = changedFields(current, changes)
    if (Object.keys(applied).length === 0) {
      return
    }
    set({ settings: { ...current, ...applied } })
    void persist(applied)
  },
  hydrate(settings) {
    set({ settings, hydrated: true, saveError: null })
  },
  setTheme(theme) {
    get().update({ theme })
  },
  setLanguage(language) {
    get().update({ language })
  },
  toggleSidebar() {
    get().update({ sidebarCollapsed: !get().settings.sidebarCollapsed })
  },
}))

/** Saves only the fields that really changed, then keeps the settings the backend returns. */
async function persist(changes: SettingsChanges): Promise<void> {
  try {
    const saved = await api.set_settings(changes)
    useSettingsStore.setState({ settings: saved, saveError: null })
  } catch (error) {
    // The settings file was left untouched; the screen says so, and the choice stays
    // visible until the app restarts with the saved value.
    useSettingsStore.setState({ saveError: errorCode(error) })
  }
}

function changedFields(current: Settings, changes: SettingsChanges): SettingsChanges {
  const result: SettingsChanges = {}
  if (changes.language !== undefined && changes.language !== current.language) {
    result.language = changes.language
  }
  if (changes.theme !== undefined && changes.theme !== current.theme) {
    result.theme = changes.theme
  }
  if (changes.outputFolder !== undefined && changes.outputFolder !== current.outputFolder) {
    result.outputFolder = changes.outputFolder
  }
  if (changes.welcomeSeen !== undefined && changes.welcomeSeen !== current.welcomeSeen) {
    result.welcomeSeen = changes.welcomeSeen
  }
  if (changes.sidebarCollapsed !== undefined && changes.sidebarCollapsed !== current.sidebarCollapsed) {
    result.sidebarCollapsed = changes.sidebarCollapsed
  }
  if (
    changes.downloadReminderSeen !== undefined &&
    changes.downloadReminderSeen !== current.downloadReminderSeen
  ) {
    result.downloadReminderSeen = changes.downloadReminderSeen
  }
  if (
    changes.dismissedUpdateVersion !== undefined &&
    changes.dismissedUpdateVersion !== current.dismissedUpdateVersion
  ) {
    result.dismissedUpdateVersion = changes.dismissedUpdateVersion
  }
  return result
}

// The backend answers a refused save with its error code as a plain string.
function errorCode(error: unknown): string {
  return typeof error === 'string' ? error : 'settings-save-failed'
}

export async function loadSettings(): Promise<void> {
  const settings = await api.get_settings()
  useSettingsStore.getState().hydrate(settings)
}
