import { create } from 'zustand'
import { api, type AppUpdate } from '../api/api'
import { useSettingsStore } from './settings'

export type AppUpdatePhase = 'available' | 'downloading' | 'ready' | 'failed'

interface AppUpdateState {
  /** The update known and not dismissed; the sidebar line shows it. */
  update: AppUpdate | null
  /** The version dismissed with Later, so that version is not shown again this session. */
  dismissedVersion: string | null
  phase: AppUpdatePhase
  /** 0-100 while the update downloads; null otherwise. */
  progress: number | null
  /** The error code when the phase is `failed`; null otherwise. */
  error: string | null
  dialogOpen: boolean
  announce(update: AppUpdate): void
  dismiss(): void
  openDialog(): void
  closeDialog(): void
  download(): Promise<void>
  install(): Promise<void>
  retry(): Promise<void>
  reset(): void
}

export const useAppUpdateStore = create<AppUpdateState>((set, get) => ({
  update: null,
  dismissedVersion: null,
  phase: 'available',
  progress: null,
  error: null,
  dialogOpen: false,

  announce(update) {
    set({ update, phase: 'available', progress: null, error: null })
  },

  dismiss() {
    const update = get().update
    if (update) {
      useSettingsStore.getState().update({ dismissedUpdateVersion: update.version })
    }
    set({
      dismissedVersion: update?.version ?? null,
      dialogOpen: false,
      phase: 'available',
      progress: null,
      error: null,
    })
  },

  openDialog() {
    if (get().update) {
      set({ dialogOpen: true })
    }
  },

  closeDialog() {
    set({ dialogOpen: false })
  },

  download() {
    return get().retry()
  },

  async install() {
    try {
      await api.install_app_update()
    } catch (rejection) {
      set({ phase: 'failed', error: updateErrorCode(rejection) })
    }
  },

  async retry() {
    if (!get().update) {
      return
    }
    set({ phase: 'downloading', progress: 0, error: null })
    const stop = api.subscribe('app-update-progress', (event) => {
      const progress =
        event.totalBytes > 0
          ? Math.min(100, Math.round((event.receivedBytes / event.totalBytes) * 100))
          : null
      set({ progress })
    })
    try {
      await api.download_app_update()
      stop()
      set({ phase: 'ready', progress: null })
    } catch (rejection) {
      stop()
      set({ phase: 'failed', error: updateErrorCode(rejection) })
    }
  },

  reset() {
    set({
      update: null,
      dismissedVersion: null,
      phase: 'available',
      progress: null,
      error: null,
      dialogOpen: false,
    })
  },
}))

function updateErrorCode(rejection: unknown): string {
  return typeof rejection === 'string' ? rejection : 'update-download-failed'
}
