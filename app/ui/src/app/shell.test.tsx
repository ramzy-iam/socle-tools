import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, TOOLS } from '@/lib/catalog'
import { createTranslator } from '@/lib/i18n/messages'
import { renderApp, resetStores } from '@/test/render-app'

const english = createTranslator('en')

describe('criterion 1: the shell matches the prototype', () => {
  it('shows the Pine sidebar with the Socle symbol, Home, Queue, the categories and Settings', async () => {
    resetStores()
    renderApp('/')

    expect(await screen.findByRole('img', { name: 'Socle Tools' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Socle Tools' })).toBeNull()

    for (const name of ['Home', 'Queue', 'Settings']) {
      expect(screen.getByRole('link', { name })).toBeTruthy()
    }
    for (const category of CATEGORIES) {
      expect(screen.getByRole('link', { name: english.t(category.nameKey) })).toBeTruthy()
    }

    const sidebar = screen.getByRole('complementary', { name: 'Sidebar' })
    expect(sidebar.className).toContain('bg-sidebar')
  })

  it('collapses to icons with Ctrl+B and names each item in a tooltip', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('link', { name: 'Home' })

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true })

    await waitFor(() => {
      expect(document.querySelector('.shell-body')?.getAttribute('data-collapsed')).toBe('true')
    })

    fireEvent.focus(screen.getByRole('link', { name: 'Home' }))
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip.textContent).toBe('Home')
  })

  it('gives each tool of 0.1 its own screen', async () => {
    for (const { category, tool } of TOOLS) {
      resetStores()
      const { unmount } = renderApp(`/tools/${category.id}/${tool.id}`)

      expect(await screen.findByRole('heading', { name: english.t(tool.nameKey) })).toBeTruthy()
      unmount()
    }
  })

  it('opens every screen of the shell', async () => {
    const screens: [string, string][] = [
      ['/queue', 'Queue'],
      ['/settings', 'Settings'],
      ['/settings/storage', 'Storage'],
      ['/settings/about', 'Something not working?'],
      ['/welcome', 'Everyday files, done on your computer.'],
    ]

    for (const [path, title] of screens) {
      resetStores()
      const { unmount } = renderApp(path)

      expect(await screen.findByRole('heading', { name: title })).toBeTruthy()
      unmount()
    }
  })
})

describe('criterion 1: the collapsed sidebar keeps the pink current-page marker', () => {
  it('keeps the pink marker on the current page and only on it', async () => {
    resetStores({ sidebarCollapsed: true })
    renderApp('/queue')
    await screen.findByRole('heading', { name: 'Queue' })

    const queue = screen.getByRole('link', { name: 'Queue' })
    expect(queue.className).toContain('before:bg-highlight-brand')
    expect(queue.className).toContain('before:-start-3')

    const home = screen.getByRole('link', { name: 'Home' })
    expect(home.className).not.toContain('before:bg-highlight-brand')
  })
})

describe('the sidebar toggle shows its shortcut hint in a tooltip', () => {
  it('has no title attribute and names the collapse shortcut on focus', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('link', { name: 'Home' })

    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(toggle.getAttribute('title')).toBeNull()

    fireEvent.focus(toggle)
    const tooltip = await screen.findByRole('tooltip')
    expect(within(tooltip).getByText(english.t('sidebar-collapse'))).toBeTruthy()
    expect(tooltip.querySelectorAll('kbd')).toHaveLength(2)
  })

  it('has no title attribute and names the expand shortcut on focus when collapsed', async () => {
    resetStores({ sidebarCollapsed: true })
    renderApp('/')
    await screen.findByRole('link', { name: 'Home' })

    const toggle = screen.getByRole('button', { name: 'Expand sidebar' })
    expect(toggle.getAttribute('title')).toBeNull()

    fireEvent.focus(toggle)
    const tooltip = await screen.findByRole('tooltip')
    expect(within(tooltip).getByText(english.t('sidebar-expand'))).toBeTruthy()
    expect(tooltip.querySelectorAll('kbd')).toHaveLength(2)
  })
})

describe('START-16 criterion 1: the sidebar toggle tooltip shows the shortcut as key boxes', () => {
  it('shows Ctrl and B in separate boxes off the Mac', async () => {
    Object.defineProperty(window.navigator, 'platform', { configurable: true, value: 'Win32' })
    resetStores()
    renderApp('/')
    await screen.findByRole('link', { name: 'Home' })

    fireEvent.focus(screen.getByRole('button', { name: 'Collapse sidebar' }))
    const tooltip = await screen.findByRole('tooltip')
    expect([...tooltip.querySelectorAll('kbd')].map((kbd) => kbd.textContent)).toEqual(['Ctrl', 'B'])
  })

  it('shows the command key and B in separate boxes on a Mac', async () => {
    Object.defineProperty(window.navigator, 'platform', { configurable: true, value: 'MacIntel' })
    resetStores()
    renderApp('/')
    await screen.findByRole('link', { name: 'Home' })

    fireEvent.focus(screen.getByRole('button', { name: 'Collapse sidebar' }))
    const tooltip = await screen.findByRole('tooltip')
    expect([...tooltip.querySelectorAll('kbd')].map((kbd) => kbd.textContent)).toEqual(['⌘', 'B'])
  })
})

describe('criterion 1: the collapsed sidebar keeps its horizontal padding', () => {
  it('keeps the current-page background a compact rectangle instead of filling the column', async () => {
    resetStores({ sidebarCollapsed: true })
    renderApp('/queue')
    await screen.findByRole('heading', { name: 'Queue' })

    const sidebar = screen.getByRole('complementary', { name: 'Sidebar' })
    expect(sidebar.className).toContain('px-3')
    expect(sidebar.className).not.toContain('px-0')

    const queue = screen.getByRole('link', { name: 'Queue' })
    expect(queue.className).toContain('w-full')
    expect(queue.className).toContain('justify-center')
    expect(queue.className).toContain('before:-start-3')
  })
})

describe('NO-MCP: AI assistants are not part of the app', () => {
  it('NO-MCP criterion 1: the sidebar and Settings offer no AI assistants entry', async () => {
    resetStores()
    renderApp('/settings')
    await screen.findByRole('heading', { name: 'Settings' })

    const sidebar = screen.getByRole('complementary', { name: 'Sidebar' })
    expect(within(sidebar).queryByRole('link', { name: 'AI assistants' })).toBeNull()

    const settingsNav = screen.getByRole('navigation', { name: 'Settings sections' })
    expect(within(settingsNav).queryByRole('link', { name: 'AI assistants' })).toBeNull()
    for (const name of ['General', 'Storage', 'About']) {
      expect(within(settingsNav).getByRole('link', { name })).toBeTruthy()
    }
  })
})
