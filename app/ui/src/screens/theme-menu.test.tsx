import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { api } from '@/lib/api/api'
import { useSettingsStore } from '@/lib/stores/settings'
import { LANGUAGE_NAMES, renderApp, resetStores } from '@/test/render-app'
import { setSystemTheme } from '@/test/setup'

describe('START-14 criterion 1: Settings offers System, Light and Dark in one menu', () => {
  it('START-14 criterion 1: lists the three choices, applies each at once and follows the computer on System', async () => {
    resetStores()
    renderApp('/settings')

    fireEvent.click(await screen.findByRole('button', { name: 'Theme: System' }))
    const options = screen.getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['System', 'Light', 'Dark'])
    expect(options[0].getAttribute('aria-selected')).toBe('true')
    for (const option of options) {
      expect(option.querySelector('svg')).toBeTruthy()
    }

    fireEvent.click(options[2])
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark')
    })
    expect(useSettingsStore.getState().settings.theme).toBe('dark')
    expect(screen.queryByRole('listbox')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Theme: Dark' }))
    fireEvent.click(screen.getByRole('option', { name: 'Light' }))
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light')
    })

    setSystemTheme(true)
    fireEvent.click(screen.getByRole('button', { name: 'Theme: Light' }))
    fireEvent.click(screen.getByRole('option', { name: 'System' }))
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark')
    })
    setSystemTheme(false)
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light')
    })
  })

  it('START-14 criterion 1: chooses with the keyboard', async () => {
    resetStores()
    renderApp('/settings')

    const trigger = await screen.findByRole('button', { name: 'Theme: System' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const list = await screen.findByRole('listbox', { name: 'Theme' })
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    fireEvent.keyDown(list, { key: 'Enter' })

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('light')
    })
    expect(screen.getByRole('button', { name: 'Theme: Light' })).toBeTruthy()
  })
})

describe('START-14 criterion 2: the welcome shows the theme menu as an icon beside the language menu', () => {
  it('START-14 criterion 2: shows no label, keeps the choice and saves it', async () => {
    resetStores({ welcomeSeen: false, theme: 'system' })
    renderApp('/')

    const language = await screen.findByRole('button', { name: 'Language: English' })
    const trigger = screen.getByRole('button', { name: 'Theme: System' })
    expect(language.parentElement?.nextElementSibling).toBe(trigger.parentElement)
    expect(trigger.textContent).toBe('')
    expect(trigger.querySelector('svg')).toBeTruthy()

    fireEvent.click(trigger)
    fireEvent.click(
      within(screen.getByRole('listbox', { name: 'Theme' })).getByRole('option', { name: 'Dark' }),
    )

    expect(screen.getByRole('button', { name: 'Theme: Dark' }).textContent).toBe('')
    expect(document.documentElement.dataset.theme).toBe('dark')
    await waitFor(async () => {
      expect((await api.get_settings()).theme).toBe('dark')
    })
  })
})

describe('START-14 criterion 3: a language menu no longer announces more languages', () => {
  it('START-14 criterion 3: lists the languages and nothing else', async () => {
    resetStores()
    renderApp('/settings')

    fireEvent.click(await screen.findByRole('button', { name: 'Language: English' }))

    const listbox = screen.getByRole('listbox', { name: 'Language' })
    expect(listbox.parentElement?.textContent).toBe(LANGUAGE_NAMES.join(''))
    expect(screen.queryByText(/more languages/i)).toBeNull()
  })
})
