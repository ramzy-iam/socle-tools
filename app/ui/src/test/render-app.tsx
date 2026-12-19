import { createMemoryHistory } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { App } from '@/App'
import { createAppRouter } from '@/app/router'
import { api } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { useAppUpdateStore } from '@/lib/stores/app-update'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'
import { useJobsStore } from '@/lib/stores/jobs'
import { useNavigationStore } from '@/lib/stores/navigation'
import { useSplashStore } from '@/lib/stores/splash'
import { DEFAULT_SETTINGS, useSettingsStore } from '@/lib/stores/settings'

// Existing screens assume the app has already been welcomed and the splash has played; a first-launch
// or splash test opts out.
export function resetStores(overrides: Partial<typeof DEFAULT_SETTINGS> = {}): void {
  mockApi.reset()
  const settings = { ...DEFAULT_SETTINGS, welcomeSeen: true, ...overrides }
  useSettingsStore.getState().hydrate(settings)
  useJobsStore.getState().setJobs([])
  useAppUpdateStore.getState().reset()
  useDroppedFilesStore.getState().clear()
  useNavigationStore.getState().reset()
  useSplashStore.setState({ phase: 'done' })
  void api.set_settings(settings)
}

export function renderApp(initialEntry = '/') {
  const history = createMemoryHistory({ initialEntries: [initialEntry] })
  const router = createAppRouter(history)
  return { router, ...render(<App router={router} />) }
}

/** The language menu, in the order it lists the shipped languages, each in its own name. */
export const LANGUAGE_NAMES = ['English', 'Español', 'Français', 'Bahasa Indonesia', 'Português (Brasil)']
