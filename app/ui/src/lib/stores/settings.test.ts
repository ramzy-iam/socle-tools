import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/api'
import { DEFAULT_SETTINGS, loadSettings, useSettingsStore } from './settings'

beforeEach(() => {
  useSettingsStore.getState().hydrate(DEFAULT_SETTINGS)
  vi.restoreAllMocks()
})

describe('criterion 1: the settings file provides the saved choice and the system language', () => {
  it('keeps the system language separate from the saved choice', async () => {
    vi.spyOn(api, 'get_settings').mockResolvedValue({ ...DEFAULT_SETTINGS, systemLanguage: 'fr' })

    await loadSettings()

    expect(useSettingsStore.getState().settings.language).toBeNull()
    expect(useSettingsStore.getState().settings.systemLanguage).toBe('fr')
  })
})

describe('criterion 2 and 3: a choice is saved as a change, never as the whole settings', () => {
  it('saves only the field that changed and keeps what the backend returns', async () => {
    const saved = { ...DEFAULT_SETTINGS, theme: 'dark' as const }
    const save = vi.spyOn(api, 'set_settings').mockResolvedValue(saved)

    useSettingsStore.getState().setTheme('dark')

    expect(save).toHaveBeenCalledWith({ theme: 'dark' })
    await vi.waitFor(() => {
      expect(useSettingsStore.getState().settings.theme).toBe('dark')
    })
  })

  it('does not call the backend when the choice is already the saved one', () => {
    const save = vi.spyOn(api, 'set_settings')

    useSettingsStore.getState().setTheme('system')

    expect(save).not.toHaveBeenCalled()
  })

  it('keeps the error code called out when the save is refused', async () => {
    vi.spyOn(api, 'set_settings').mockRejectedValue('settings-newer-version')

    useSettingsStore.getState().setTheme('dark')

    await vi.waitFor(() => {
      expect(useSettingsStore.getState().saveError).toBe('settings-newer-version')
    })
    expect(useSettingsStore.getState().settings.theme).toBe('dark')
  })
})
