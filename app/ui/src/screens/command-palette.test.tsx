import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, resetStores } from '@/test/render-app'

const GREETING = /^(Good morning|Good afternoon|Good evening)$/

async function openPalette(): Promise<HTMLElement> {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  return screen.findByRole('dialog', { name: 'Command palette' })
}

describe('START-03 criterion 3: Ctrl/Cmd+K opens a palette that finds tools and actions', () => {
  it('opens anywhere with Ctrl+K and finds tools and actions the same way', async () => {
    resetStores()
    renderApp('/queue')
    await screen.findByRole('heading', { name: 'Queue' })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })

    fireEvent.change(input, { target: { value: 'comp' } })
    const tools = await within(dialog).findAllByRole('option')
    expect(tools.map((option) => option.textContent).join(' ')).toContain('Compress PDF')
    expect(tools.map((option) => option.textContent).join(' ')).toContain('Compress images')
    expect(dialog.textContent).toContain('Tools')

    fireEvent.change(input, { target: { value: 'settings' } })
    const settings = await within(dialog).findByRole('option', { name: /Settings/ })
    expect(settings.getAttribute('aria-selected')).toBe('true')
    expect(dialog.textContent).toContain('Go to')

    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
  })

  it('also opens with Cmd+K and finds Queue and Report a problem', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' })
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })

    fireEvent.change(input, { target: { value: 'queue' } })
    expect(await within(dialog).findByRole('option', { name: /Queue/ })).toBeTruthy()

    fireEvent.change(input, { target: { value: 'report' } })
    expect(await within(dialog).findByRole('option', { name: /Report a problem/ })).toBeTruthy()
  })

  it('closes with Escape and gives focus back to where it was', async () => {
    resetStores()
    renderApp('/')
    const browse = await screen.findByRole('link', { name: 'Browse all tools' })
    browse.focus()

    const dialog = await openPalette()
    fireEvent.keyDown(within(dialog).getByRole('combobox', { name: 'Command palette' }), { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull()
    })
    await waitFor(() => {
      expect(document.activeElement).toBe(browse)
    })
  })
})

describe('START-03 criterion 4: Back returns where a tool was opened from', () => {
  it('names Home when the tool came from the palette', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
    fireEvent.change(input, { target: { value: 'merge' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Merge PDF' })).toBeTruthy()

    const back = screen.getByRole('button', { name: 'Back to Home' })
    fireEvent.click(back)

    expect(await screen.findByRole('heading', { name: GREETING })).toBeTruthy()
  })
})

describe('START-03 criterion 5: a tool from a later version is not shown', () => {
  it('leaves later tools out of search, the palette and browsing', async () => {
    resetStores()
    renderApp('/')
    const input = await screen.findByRole('combobox', { name: 'What do you want to do?' })

    for (const word of ['archive', 'rotate', 'password']) {
      fireEvent.change(input, { target: { value: word } })
      expect(
        await screen.findByText('No tool for that yet. Try “compress”, “convert” or “merge”.'),
      ).toBeTruthy()
      expect(screen.queryAllByRole('option')).toHaveLength(0)
    }

    const dialog = await openPalette()
    const paletteInput = within(dialog).getByRole('combobox', { name: 'Command palette' })
    fireEvent.change(paletteInput, { target: { value: 'archive' } })
    expect(
      await within(dialog).findByText(
        'No tool or action for that yet. Try “compress”, “convert” or “merge”.',
      ),
    ).toBeTruthy()
    expect(within(dialog).queryAllByRole('option')).toHaveLength(0)

    fireEvent.keyDown(paletteInput, { key: 'Escape' })
    fireEvent.click(screen.getByRole('link', { name: 'Browse all tools' }))

    expect(await screen.findByRole('heading', { name: 'All tools' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Archives/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Rotate/ })).toBeNull()
  })
})
