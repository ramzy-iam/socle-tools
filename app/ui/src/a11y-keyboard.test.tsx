import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type Job, type JobItem } from '@/lib/api/api'
import { useJobsStore } from '@/lib/stores/jobs'
import { addImages, addPdfs, fileNames, openTool } from '@/test/tool-helpers'
import { renderApp, resetStores } from '@/test/render-app'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, summary'

afterEach(() => {
  vi.restoreAllMocks()
})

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

  it('uses the Home search with only the keyboard, and Escape clears it', async () => {
    resetStores()
    renderApp('/')
    const input = await screen.findByRole('combobox', { name: 'What do you want to do?' })
    input.focus()

    fireEvent.change(input, { target: { value: 'smaller' } })
    expect((await screen.findAllByRole('option')).length).toBeGreaterThan(0)

    fireEvent.keyDown(input, { key: 'Escape' })
    expect((input as HTMLInputElement).value).toBe('')
    expect(input.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('listbox')).toBeNull()

    fireEvent.change(input, { target: { value: 'smaller' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Compress images' })).toBeTruthy()
  })

  it('shows the token focus ring on the Home search field', async () => {
    resetStores()
    renderApp('/')
    const input = await screen.findByRole('combobox', { name: 'What do you want to do?' })
    input.focus()

    const field = input.closest('div')
    expect(field?.className).toContain('focus-within:border-ring')
    expect(field?.className).toContain('focus-within:ring-ring')
  })

  it('puts the choose files control in the tab order on Home and on a tool screen', async () => {
    resetStores()
    const home = renderApp('/')
    const choose = await screen.findByRole('button', { name: 'Choose files' })
    expect(choose.tabIndex).toBeGreaterThanOrEqual(0)
    expect(choose.className).toContain('focus-visible:ring-2')
    expect(choose.className).toContain('focus-visible:ring-ring')
    home.unmount()

    openTool('pdf', 'compress-pdf')
    const add = await screen.findByRole('button', { name: 'Add PDFs' })
    expect(add.tabIndex).toBeGreaterThanOrEqual(0)
    expect(add.getAttribute('aria-hidden')).toBeNull()
    expect(add.closest('[inert]')).toBeNull()
  })

  it('opens the dropped screen with the files chosen from Home', async () => {
    vi.spyOn(api, 'pick_files').mockResolvedValue(['C:\\Users\\you\\Documents\\scan.pdf'])
    resetStores()
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: 'Choose files' }))

    expect(await screen.findByRole('heading', { name: 'What do you want to do?' })).toBeTruthy()
    expect(screen.getByText('1 file ready')).toBeTruthy()
  })

  it('reaches Cancel, Retry and Show in folder in the queue with the focus ring', async () => {
    resetStores()
    renderApp('/queue')
    await screen.findByRole('heading', { name: 'Queue' })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    act(() => {
      useJobsStore.getState().setJobs([
        queueJob('running', 'compress-video', 'running', item({ path: '/videos/holiday.mov', progress: 42 })),
        queueJob(
          'done',
          'compress-pdf',
          'done',
          item({
            path: '/docs/report.pdf',
            state: 'done',
            progress: 100,
            output: '/docs/report-compressed.pdf',
          }),
        ),
        queueJob(
          'retry',
          'convert-images',
          'done',
          item({
            path: '/photos/IMG_4031.HEIC',
            state: 'failed',
            progress: null,
            error: { code: 'file-damaged', args: { name: 'IMG_4031.HEIC' } },
          }),
        ),
      ])
    })

    const controls = [
      screen.getByRole('button', { name: 'Cancel' }),
      screen.getByRole('button', { name: 'Retry 1' }),
      screen.getByRole('button', { name: 'Show in folder' }),
    ]
    for (const control of controls) {
      expect(control.tabIndex).toBeGreaterThanOrEqual(0)
      expect(control.className).toContain('focus-visible:ring-2')
      expect(control.className).toContain('focus-visible:ring-ring')
    }
  })

  it('puts the output folder Change button after the options and before the main button', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    const option = screen.getByRole('radio', { name: /Recommended/ })
    const change = screen.getByRole('button', { name: 'Change' })
    const main = screen.getByRole('button', { name: 'Compress 3 PDFs' })

    expect(option.compareDocumentPosition(change) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(change.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(change.tabIndex).toBeGreaterThanOrEqual(0)
  })

  it('moves files with the keyboard and keeps the move handle focusable', async () => {
    const cases = [
      {
        open: () => openTool('pdf', 'merge-pdf'),
        add: addPdfs,
        handle: 'Move report-2026.pdf',
        expected: ['scan-contract.pdf', 'report-2026.pdf'],
      },
      {
        open: () => openTool('pdf', 'images-pdf'),
        add: addImages,
        handle: 'Move IMG_4012.HEIC',
        expected: ['IMG_4013.HEIC', 'IMG_4012.HEIC'],
      },
    ]

    for (const entry of cases) {
      const view = entry.open()
      await entry.add()

      const handle = screen.getByRole('button', { name: entry.handle })
      expect(handle.tabIndex).toBeGreaterThanOrEqual(0)
      expect(handle.className).toContain('focus-visible:ring-2')

      fireEvent.keyDown(handle, { key: 'ArrowDown' })

      expect(fileNames().slice(0, 2)).toEqual(entry.expected)
      view.unmount()
    }
  })
})

function item(patch: Partial<JobItem> & Pick<JobItem, 'path'>): JobItem {
  const merged: JobItem = {
    state: 'running',
    progress: 0,
    output: null,
    outputs: [],
    keptOriginal: false,
    largerThanOriginal: false,
    inputSize: 4_200_000,
    outputSize: null,
    notice: null,
    error: null,
    ...patch,
  }
  if (merged.outputs.length > 0 || merged.output === null) {
    return merged
  }
  return {
    ...merged,
    outputs: [{ path: merged.output, size: merged.outputSize, keptOriginal: merged.keptOriginal }],
  }
}

function queueJob(id: string, toolId: string, state: Job['state'], jobItem: JobItem): Job {
  return {
    id,
    toolId,
    state,
    origin: 'user',
    createdAt: new Date().toISOString(),
    error: null,
    items: [jobItem],
  }
}
