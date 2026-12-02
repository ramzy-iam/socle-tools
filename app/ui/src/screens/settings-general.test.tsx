import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { useSettingsStore } from '@/lib/stores/settings'
import { setSystemTheme } from '@/test/setup'
import { renderApp, resetStores } from '@/test/render-app'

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
  it('lists English and Français once with the note, then shows every text in French', async () => {
    resetStores()
    renderApp('/settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }))

    const options = screen.getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['English', 'Français'])
    expect(screen.getByText('More languages are added as translations are ready.')).toBeTruthy()

    fireEvent.click(options[1])

    expect(await screen.findByRole('heading', { name: 'Paramètres' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Langue : Français' })).toBeTruthy()
    expect(screen.getByText('Langue')).toBeTruthy()
    expect(screen.getByText('Thème')).toBeTruthy()
  })
})

describe('criterion 3: the theme choice offers System, Light and Dark, System first and by default', () => {
  it('shows an icon and a label for each choice, System first and selected, and applies each one', async () => {
    resetStores()
    renderApp('/settings')

    const group = await screen.findByRole('radiogroup', { name: 'App theme' })
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((radio) => radio.textContent)).toEqual(['System', 'Light', 'Dark'])
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    for (const radio of radios) {
      expect(radio.querySelector('svg')).toBeTruthy()
    }

    fireEvent.click(radios[2])
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark')
    })
    expect(useSettingsStore.getState().settings.theme).toBe('dark')

    fireEvent.click(radios[1])
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light')
    })

    setSystemTheme(true)
    fireEvent.click(radios[0])
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark')
    })

    setSystemTheme(false)
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light')
    })
  })
})

describe('criterion 4: a settings file from a newer version is refused with a clear error', () => {
  it('sends only the change and shows the translated message instead of pretending it saved', async () => {
    resetStores()
    const save = vi.spyOn(api, 'set_settings').mockRejectedValue('settings-newer-version')
    try {
      renderApp('/settings')

      const group = await screen.findByRole('radiogroup', { name: 'App theme' })
      fireEvent.click(within(group).getByRole('radio', { name: 'Dark' }))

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
