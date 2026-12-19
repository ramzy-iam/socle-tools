import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { useSettingsStore } from '@/lib/stores/settings'
import { LANGUAGE_NAMES, renderApp, resetStores } from '@/test/render-app'

describe('criterion 1: a French system opens in French, an unsupported language in English', () => {
  it('shows the first launch in French on a French system and in English on an unsupported one', async () => {
    resetStores({ welcomeSeen: false, systemLanguage: 'fr' })
    const french = renderApp('/')
    expect(
      await screen.findByRole('heading', {
        name: 'Vos fichiers du quotidien, traités sur votre ordinateur.',
      }),
    ).toBeTruthy()
    french.unmount()

    resetStores({ welcomeSeen: false, systemLanguage: 'de' })
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: 'Everyday files, done on your computer.' }),
    ).toBeTruthy()
  })
})

describe('criterion 2: Settings lists each language once, in its own name, and switches without restart', () => {
  it('lists each shipped language once, in its own name, then shows every text in French', async () => {
    resetStores()
    renderApp('/settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }))

    const options = screen.getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(LANGUAGE_NAMES)

    fireEvent.click(screen.getByRole('option', { name: 'Français' }))

    expect(await screen.findByRole('heading', { name: 'Paramètres' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Langue : Français' })).toBeTruthy()
    expect(screen.getByText('Langue')).toBeTruthy()
    expect(screen.getByText('Thème')).toBeTruthy()
  })
})

describe('criterion 4: a settings file from a newer version is refused with a clear error', () => {
  it('sends only the change and shows the translated message instead of pretending it saved', async () => {
    resetStores()
    const save = vi.spyOn(api, 'set_settings').mockRejectedValue('settings-newer-version')
    try {
      renderApp('/settings')

      fireEvent.click(await screen.findByRole('button', { name: 'Theme: System' }))
      fireEvent.click(screen.getByRole('option', { name: 'Dark' }))

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBe(
        'This settings file was written by a newer version of Socle Tools. Update the app to change your settings.',
      )
      expect(save).toHaveBeenCalledWith({ theme: 'dark' })
      expect(useSettingsStore.getState().settings.theme).toBe('dark')
    } finally {
      save.mockRestore()
    }
  })
})

describe('criterion 5: Settings matches the prototype where a review noted a gap', () => {
  it('keeps where results go in the panel with Language and Theme, and the segmented control shows a focus ring', async () => {
    resetStores()
    renderApp('/settings')

    const language = await screen.findByText('Language')
    const panel = language.closest('section')
    expect(panel).toBeTruthy()
    const general = within(panel as HTMLElement)
    expect(general.getByText('Theme')).toBeTruthy()
    expect(general.getByText('Where results go')).toBeTruthy()

    const group = general.getByRole('radiogroup', { name: 'Where results go' })
    const selected = within(group).getByRole('radio', { name: 'Next to originals' })
    expect(selected.className).toContain('focus-visible:ring-2')
    expect(selected.getAttribute('aria-checked')).toBe('true')
  })
})
