import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { useJobsStore } from '@/lib/stores/jobs'
import { renderApp, resetStores } from '@/test/render-app'
import { addPdfs, mockStartJob, openTool } from '@/test/tool-helpers'

function dropFiles(...names: string[]): void {
  const paths = names.map((name) => `C:\\Users\\you\\Documents\\${name}`)
  act(() => {
    mockApi.simulateFileDrag({ type: 'enter' })
    mockApi.simulateFileDrag({ type: 'drop', paths })
  })
}

function headingWithoutDescription(name: string): void {
  const heading = screen.getByRole('heading', { name })
  const header = heading.closest('header')
  expect(header).not.toBeNull()
  expect(header?.querySelector('p')).toBeNull()
}

function toolLinks(prefix: string): HTMLElement[] {
  const main = screen.getByRole('main')
  return within(main)
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href')?.startsWith(prefix)) as HTMLElement[]
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('START-12 criterion 1: Home has no greeting and the drop zone comes first', () => {
  it('shows the Home heading to screen readers only, then the drop card before the field', async () => {
    resetStores()
    renderApp('/')

    const title = await screen.findByRole('heading', { level: 1 })
    expect(title.textContent).toBe('Home')
    expect(title.className).toContain('sr-only')
    expect(screen.queryByText(/Good (morning|afternoon|evening)/)).toBeNull()

    const drop = screen.getByRole('heading', { name: 'Drop your files here' })
    const field = screen.getByRole('combobox', { name: 'What do you want to do?' })
    expect(drop.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('START-12 criterion 2: no filler line under the title of sidebar pages', () => {
  it('keeps the title alone on a category, All tools, the Queue and Settings, and the description on a tool', async () => {
    resetStores()
    const category = renderApp('/tools/pdf')
    await screen.findByRole('heading', { name: 'PDF' })
    headingWithoutDescription('PDF')
    category.unmount()

    resetStores()
    const browse = renderApp('/tools')
    await screen.findByRole('heading', { name: 'All tools' })
    headingWithoutDescription('All tools')
    browse.unmount()

    resetStores()
    const queue = renderApp('/queue')
    await screen.findByRole('heading', { name: 'Queue' })
    headingWithoutDescription('Queue')
    queue.unmount()

    resetStores()
    const settings = renderApp('/settings')
    await screen.findByRole('heading', { name: 'Settings' })
    headingWithoutDescription('Settings')
    settings.unmount()

    resetStores()
    renderApp('/tools/pdf/compress-pdf')
    await screen.findByRole('heading', { name: 'Compress PDF' })
    expect(screen.getByText('Smaller for email')).toBeTruthy()
  })
})

describe('START-12 criterion 3: tools are rows on a category and Files dropped, a grid on All tools, and never lift', () => {
  it('renders rows and a grid, with no hover lift on any tool card', async () => {
    resetStores()
    const category = renderApp('/tools/pdf')
    await screen.findByRole('heading', { name: 'PDF' })
    const categoryTools = toolLinks('/tools/pdf/')
    expect(categoryTools.length).toBeGreaterThan(0)
    for (const link of categoryTools) {
      expect(link.getAttribute('data-layout')).toBe('row')
      expect(link.className).not.toContain('-translate-y')
    }
    category.unmount()

    resetStores()
    const browse = renderApp('/tools')
    await screen.findByRole('heading', { name: 'All tools' })
    const browseTools = toolLinks('/tools/')
    expect(browseTools.length).toBeGreaterThan(0)
    for (const link of browseTools) {
      expect(link.getAttribute('data-layout')).toBe('grid')
      expect(link.className).not.toContain('-translate-y')
    }
    browse.unmount()

    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home' })
    dropFiles('scan.pdf', 'report.pdf', 'invoice.pdf')
    await screen.findByRole('heading', { name: 'For the 3 PDFs' })
    const droppedTools = toolLinks('/tools/pdf/')
    expect(droppedTools.length).toBeGreaterThan(0)
    for (const link of droppedTools) {
      expect(link.getAttribute('data-layout')).toBe('row')
      expect(link.className).not.toContain('-translate-y')
    }
  })
})

describe('START-12 criterion 4: small labels are in normal case', () => {
  it('writes Tools, For the 3 PDFs and or without capitals', async () => {
    resetStores()
    renderApp('/')

    const toolsLabel = await screen.findByText('Tools')
    expect(toolsLabel.textContent).toBe('Tools')
    expect(toolsLabel.className).not.toContain('uppercase')

    const or = screen.getByText('or')
    expect(or.textContent).toBe('or')
    expect(or.className).not.toContain('uppercase')

    dropFiles('scan.pdf', 'report.pdf', 'invoice.pdf')
    const group = await screen.findByRole('heading', { name: 'For the 3 PDFs' })
    expect(group.className).not.toContain('uppercase')
  })
})

describe('START-12 criterion 5: assistant icons are logos or neutral app icons, never letters', () => {
  it('shows an icon without text on every assistant row', async () => {
    resetStores()
    const { container } = renderApp('/assistants')
    await screen.findByRole('heading', { name: 'AI assistants' })
    fireEvent.click(screen.getByRole('switch', { name: 'Allow AI assistants' }))
    await screen.findByRole('heading', { name: 'Assistants' })

    const badges = container.querySelectorAll('[data-assistant-icon]')
    expect(badges).toHaveLength(7)
    for (const badge of badges) {
      expect(badge.textContent).toBe('')
      expect(badge.querySelector('svg, img')).toBeTruthy()
    }
  })
})

describe('START-12 criterion 6: a video without a picture gets a neutral frame', () => {
  it('shows a plain surface frame and a muted play icon', async () => {
    openTool('video', 'download-video')
    await screen.findByRole('heading', { name: 'Download video' })

    const input = screen.getByRole('textbox', { name: 'Video link' })
    fireEvent.change(input, { target: { value: 'https://www.youtube.com/watch?v=8hP9D6kZseM' } })
    fireEvent.submit(input.closest('form') as HTMLFormElement)

    const frame = await screen.findByTestId('video-thumb')
    expect(frame.className).toContain('bg-surface-sunken')
    expect(frame.className).not.toContain('gradient')
    expect(frame.querySelector('svg')).toBeTruthy()
  })
})

describe('START-12 criterion 7: text sizes and corners come from the design scale', () => {
  it('renders no ad hoc text size or corner radius on a screen', async () => {
    const routes = [
      '/',
      '/dropped',
      '/tools',
      '/tools/pdf',
      '/tools/pdf/compress-pdf',
      '/tools/video/download-video',
      '/queue',
      '/settings',
      '/settings/storage',
      '/assistants',
    ]

    for (const route of routes) {
      resetStores()
      const { container, unmount } = renderApp(route)
      await screen.findByRole('main')
      expect(container.querySelectorAll('[class*="text-["]')).toHaveLength(0)
      expect(container.querySelectorAll('[class*="rounded-["]')).toHaveLength(0)
      unmount()
    }
  })
})

describe('START-12 criterion 8: files ready is neutral, pink stays on the current page marker', () => {
  it('shows a neutral card without the highlight colours', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home' })

    dropFiles('scan.pdf', 'report.pdf', 'invoice.pdf')
    await screen.findByRole('heading', { name: 'For the 3 PDFs' })

    const card = screen.getByTestId('dropped-ready')
    expect(card.className).toContain('bg-surface')
    expect(card.className).not.toContain('highlight')
    expect(card.innerHTML).not.toContain('highlight')
  })
})

describe('START-12 criterion 9: one word per action', () => {
  it('uses Clear on every Storage row, Not now to decline an assistant, and Browse all tools on an empty Queue', async () => {
    resetStores()
    const storage = renderApp('/settings/storage')
    await screen.findByText(/Socle Tools uses/)
    expect(screen.getAllByRole('button', { name: /^Clear / })).toHaveLength(5)
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull()
    storage.unmount()

    resetStores()
    await api.set_mcp_enabled(true)
    await api.connect_assistant('claude-desktop')
    const declined = renderApp('/')
    await screen.findByRole('heading', { name: 'Home' })
    act(() => {
      mockApi.simulateAssistantRequest()
    })
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => {
      expect(dialog.isConnected).toBe(false)
    })
    declined.unmount()

    resetStores()
    renderApp('/queue')
    expect(await screen.findByText('Nothing running')).toBeTruthy()
    const browse = screen.getByRole('link', { name: 'Browse all tools' })
    expect(browse.getAttribute('href')).toBe('/tools')
  })
})

describe('START-12 criterion 10: a tool main button is disabled while its job runs', () => {
  it('disables the Compress PDF button once the job has started', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    const start = mockStartJob('running')
    const button = screen.getByRole('button', { name: 'Compress 3 PDFs' }) as HTMLButtonElement
    expect(button.disabled).toBe(false)

    fireEvent.click(button)

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
      expect(useJobsStore.getState().jobs).toHaveLength(1)
    })
    expect((screen.getByRole('button', { name: 'Compress 3 PDFs' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
