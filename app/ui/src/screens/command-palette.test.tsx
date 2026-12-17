import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { renderApp, resetStores } from '@/test/render-app'

const HOME_HEADING = /^Home$/

async function openPalette(): Promise<HTMLElement> {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  return screen.findByRole('dialog', { name: 'Command palette' })
}

function optionName(option: HTMLElement): string {
  return option.querySelector('.font-semibold')?.textContent ?? ''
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
    await screen.findByRole('heading', { name: HOME_HEADING })

    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' })
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })

    fireEvent.change(input, { target: { value: 'queue' } })
    expect(await within(dialog).findByRole('option', { name: /Queue/ })).toBeTruthy()

    fireEvent.change(input, { target: { value: 'report' } })
    expect(await within(dialog).findByRole('option', { name: /Report a problem/ })).toBeTruthy()
  })

  it('FEED-04: the Report a problem action opens a prefilled issue', async () => {
    const open = vi.spyOn(api, 'open_external').mockResolvedValue(undefined)
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: HOME_HEADING })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
    fireEvent.change(input, { target: { value: 'report' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    await waitFor(() => {
      expect(open).toHaveBeenCalledOnce()
    })
    const reportUrl = String(open.mock.calls[0][0])
    expect(reportUrl).toContain('/issues/new?template=bug_report.yml')
    expect(reportUrl).toContain('version=0.1.0')
    expect(reportUrl).toContain(`system=${encodeURIComponent('windows x86_64')}`)

    open.mockRestore()
  })

  it('finds the same first tool as the Home field for everyday words', async () => {
    for (const word of ['smaller', 'heic', 'iphone', 'whatsapp']) {
      resetStores()
      const { unmount } = renderApp('/')
      const field = await screen.findByRole('combobox', { name: 'What do you want to do?' })
      fireEvent.change(field, { target: { value: word } })

      const [homeFirst] = await screen.findAllByRole('option')
      const dialog = await openPalette()
      const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
      fireEvent.change(input, { target: { value: word } })

      const [paletteFirst] = await within(dialog).findAllByRole('option')
      expect(optionName(paletteFirst)).toBe(optionName(homeFirst))
      unmount()
    }
  })

  it('marks the selected tool with one Enter key box', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('combobox', { name: 'What do you want to do?' })
    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })

    fireEvent.change(input, { target: { value: 'comp' } })

    const options = await within(dialog).findAllByRole('option')
    const [selected] = options.filter((option) => option.getAttribute('data-selected') === 'true')
    const keys = selected.querySelectorAll('kbd')
    const [unselected] = options.filter((option) => option.getAttribute('data-selected') !== 'true')

    expect(keys).toHaveLength(1)
    expect(keys[0].textContent).toBe('↵')
    expect(keys[0].parentElement?.className).toContain('group-data-[selected=true]:flex')
    expect(unselected.querySelector('kbd')?.parentElement?.className).toContain('hidden')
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
    await screen.findByRole('heading', { name: HOME_HEADING })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
    fireEvent.change(input, { target: { value: 'merge' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Merge PDF' })).toBeTruthy()

    const back = screen.getByRole('button', { name: 'Back to Home' })
    fireEvent.click(back)

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeTruthy()
  })

  it('names Home when the palette was opened on a category page', async () => {
    resetStores()
    renderApp('/tools/images')
    await screen.findByRole('heading', { name: 'Images' })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
    fireEvent.change(input, { target: { value: 'resize' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Resize images' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeTruthy()
  })
})

describe('PALETTE-RING', () => {
  it('the palette search field draws no focus frame of its own', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: HOME_HEADING })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
    const field = input.parentElement

    expect(field).not.toBeNull()
    expect(field?.className).not.toContain('focus-within:ring')
  })
})

describe('NO-MCP: AI assistants are not part of the app', () => {
  it('NO-MCP criterion 2: the command palette has no assistant entry', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: HOME_HEADING })

    const dialog = await openPalette()
    const input = within(dialog).getByRole('combobox', { name: 'Command palette' })
    fireEvent.change(input, { target: { value: 'assistant' } })

    expect(
      await within(dialog).findByText(
        'No tool or action for that yet. Try “compress”, “convert” or “merge”.',
      ),
    ).toBeTruthy()
    expect(within(dialog).queryAllByRole('option')).toHaveLength(0)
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
