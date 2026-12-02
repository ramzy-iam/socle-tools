import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { useSettingsStore } from '@/lib/stores/settings'
import { renderApp, resetStores } from '@/test/render-app'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion 1: results go next to their originals by default', () => {
  it('selects Next to originals and stores no folder', async () => {
    resetStores()
    renderApp('/settings')

    expect(await screen.findByText('Where results go')).toBeTruthy()

    const originals = screen.getByRole('radio', { name: 'Next to originals' })
    const oneFolder = screen.getByRole('radio', { name: 'One folder' })
    expect(originals.getAttribute('aria-checked')).toBe('true')
    expect(oneFolder.getAttribute('aria-checked')).toBe('false')
    expect(useSettingsStore.getState().settings.outputFolder).toBeNull()
  })
})

describe('criterion 2: a folder chosen in Settings receives the results', () => {
  it('stores the folder, shows it, and returns to originals when asked', async () => {
    vi.spyOn(api, 'pick_folder').mockResolvedValue('/Users/amina/Results')
    resetStores()
    renderApp('/settings')

    await screen.findByText('Where results go')
    fireEvent.click(screen.getByRole('radio', { name: 'One folder' }))

    expect(await screen.findByText('/Users/amina/Results')).toBeTruthy()
    expect(useSettingsStore.getState().settings.outputFolder).toBe('/Users/amina/Results')
    expect(screen.getByRole('radio', { name: 'One folder' }).getAttribute('aria-checked')).toBe('true')
    expect(api.pick_folder).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('radio', { name: 'Next to originals' }))

    await waitFor(() => {
      expect(useSettingsStore.getState().settings.outputFolder).toBeNull()
    })
    expect(screen.queryByText('/Users/amina/Results')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Next to originals' }).getAttribute('aria-checked')).toBe('true')
  })

  it('keeps next to originals when the folder picker is cancelled', async () => {
    vi.spyOn(api, 'pick_folder').mockResolvedValue(null)
    resetStores()
    renderApp('/settings')

    await screen.findByText('Where results go')
    fireEvent.click(screen.getByRole('radio', { name: 'One folder' }))

    await waitFor(() => {
      expect(api.pick_folder).toHaveBeenCalledTimes(1)
    })
    expect(useSettingsStore.getState().settings.outputFolder).toBeNull()
    expect(screen.getByRole('radio', { name: 'Next to originals' }).getAttribute('aria-checked')).toBe('true')
  })
})
