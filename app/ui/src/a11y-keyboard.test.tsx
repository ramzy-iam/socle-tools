import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { api } from '@/lib/api/api'
import { renderApp, resetStores } from '@/test/render-app'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, summary'

describe('criterion 1: every action is reachable with the keyboard, focus is visible and the order is logical', () => {
  it('starts with a Skip to content link that puts focus on the main region', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('main', { name: 'Main content' })

    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(document.querySelectorAll('a[href], button')[0]).toBe(skip)

    fireEvent.click(skip)

    expect(document.activeElement).toBe(screen.getByRole('main'))
  })

  it('puts the sidebar before the page content and marks the current page', async () => {
    resetStores()
    renderApp('/queue')
    await screen.findByRole('heading', { name: 'Queue' })

    const queue = screen.getByRole('link', { name: 'Queue' })
    const home = screen.getByRole('link', { name: 'Home' })
    const main = screen.getByRole('main')

    expect(queue.getAttribute('aria-current')).toBe('page')
    expect(home.getAttribute('aria-current')).toBeNull()
    expect(queue.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('marks the current settings section in the settings menu', async () => {
    resetStores()
    renderApp('/settings/storage')
    await screen.findByRole('heading', { name: 'Settings' })

    const storage = await screen.findByRole('link', { name: 'Storage' })
    await waitFor(() => {
      expect(storage.getAttribute('aria-current')).toBe('page')
    })
    expect(screen.getByRole('link', { name: 'General' }).getAttribute('aria-current')).toBeNull()
  })

  it('keeps every Home action in the tab order and visible', async () => {
    resetStores()
    renderApp('/')
    const main = await screen.findByRole('main')

    const controls = Array.from(
      main.querySelectorAll<HTMLElement>('a[href], button, input, [role="switch"], [role="radio"]'),
    )
    expect(controls.length).toBeGreaterThan(0)
    for (const control of controls) {
      expect(control.tabIndex).toBeGreaterThanOrEqual(0)
      expect(control.closest('[inert]')).toBeNull()
      expect(control.getAttribute('aria-hidden')).toBeNull()
    }
  })

  it('shows a token focus ring on sidebar links, settings links and collapsible panels', async () => {
    resetStores()
    await api.set_mcp_enabled(true)
    renderApp('/assistants')
    await screen.findByRole('heading', { name: 'AI assistants' })
    await waitFor(() => {
      expect(document.querySelectorAll('summary').length).toBe(2)
    })

    const sidebar = screen.getByRole('complementary', { name: 'Sidebar' })
    const focusable = [
      within(sidebar).getByRole('link', { name: 'Home' }),
      within(sidebar).getByRole('link', { name: 'AI assistants' }),
      await screen.findByRole('link', { name: 'General' }),
      ...Array.from(document.querySelectorAll('summary')),
    ]

    expect(focusable.length).toBe(5)
    for (const element of focusable) {
      expect(element?.className).toContain('focus-visible:ring-2')
      expect(element?.className).toContain('focus-visible:ring-ring')
    }
  })

  it('closes the command palette with Escape and gives focus back', async () => {
    resetStores()
    renderApp('/')
    const search = await screen.findByRole('combobox', { name: 'What do you want to do?' })
    search.focus()

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' })
    expect(dialog).toBeTruthy()

    fireEvent.keyDown(dialog, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull()
    })
    await waitFor(() => {
      expect(document.activeElement).toBe(search)
    })
  })

  it('closes the language menu with Escape and returns focus to its button', async () => {
    resetStores({ welcomeSeen: false })
    renderApp('/welcome')
    const trigger = await screen.findByRole('button', { name: 'Language: English' })

    fireEvent.click(trigger)
    const list = await screen.findByRole('listbox', { name: 'Language' })
    fireEvent.keyDown(list, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('listbox', { name: 'Language' })).toBeNull()
    })
    expect(document.activeElement).toBe(trigger)
  })

  it('leaves no focusable control inside an inert region outside the welcome screen', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: /^(Good morning|Good afternoon|Good evening)$/ })

    for (const node of document.querySelectorAll<HTMLElement>(FOCUSABLE)) {
      expect(node.closest('[inert]')).toBeNull()
    }
  })
})
