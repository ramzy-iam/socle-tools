import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@/lib/api/mock'
import { renderApp, resetStores } from '@/test/render-app'
import { fileNames } from '@/test/tool-helpers'

const HOME_HEADING = /^Home$/
const BACK = /^Back to/

afterEach(() => {
  vi.restoreAllMocks()
})

function dropFiles(...names: string[]): void {
  const paths = names.map((name) => `C:\\Users\\you\\Documents\\${name}`)
  act(() => {
    mockApi.simulateFileDrag({ type: 'enter' })
    mockApi.simulateFileDrag({ type: 'drop', paths })
  })
}

async function openMergePdfFrom(entry: string) {
  cleanup()
  resetStores()
  const rendered = renderApp(entry)
  await screen.findByRole('heading', { level: 1 })
  await act(async () => {
    await rendered.router.navigate({
      to: '/tools/$categoryId/$toolId',
      params: { categoryId: 'pdf', toolId: 'merge-pdf' },
    })
  })
  await screen.findByRole('heading', { name: 'Merge PDF' })
  return rendered
}

describe('START-13 criterion 1: Back returns to the page that opened the tool and names it', () => {
  it('START-13 criterion 1: names Home, a category or All tools', async () => {
    await openMergePdfFrom('/')
    expect(screen.getByRole('button', { name: 'Back to Home' }).textContent).toContain('Home')
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeTruthy()

    await openMergePdfFrom('/tools/pdf')
    fireEvent.click(screen.getByRole('button', { name: 'Back to PDF' }))
    expect(await screen.findByRole('heading', { name: 'PDF' })).toBeTruthy()

    await openMergePdfFrom('/tools')
    fireEvent.click(screen.getByRole('button', { name: 'Back to All tools' }))
    expect(await screen.findByRole('heading', { name: 'All tools' })).toBeTruthy()
  })

  it('START-13 criterion 1: the palette and Files dropped count as Home', async () => {
    resetStores()
    renderApp('/tools/pdf')
    await screen.findByRole('heading', { name: 'PDF' })
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const input = await screen.findByRole('combobox', { name: 'Command palette' })
    fireEvent.change(input, { target: { value: 'merge' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await screen.findByRole('heading', { name: 'Merge PDF' })
    expect(screen.getByRole('button', { name: 'Back to Home' })).toBeTruthy()

    await openMergePdfFrom('/dropped')
    expect(screen.getByRole('button', { name: 'Back to Home' })).toBeTruthy()
  })
})

describe('START-13 criterion 2: a sidebar page has no Back', () => {
  it('START-13 criterion 2: Home, Queue, a category, All tools, Settings and its tabs, AI assistants', async () => {
    for (const entry of [
      '/',
      '/queue',
      '/tools/pdf',
      '/tools',
      '/settings',
      '/settings/storage',
      '/settings/about',
      '/assistants',
    ]) {
      resetStores()
      const { unmount } = renderApp(entry)
      await screen.findByRole('heading', { level: 1 })
      expect(screen.queryByRole('button', { name: BACK }), entry).toBeNull()
      unmount()
    }
  })
})

describe('START-13 criterion 3: a tool keeps the same Back as its state changes', () => {
  it('START-13 criterion 3: still goes to the category after files are dropped on the tool', async () => {
    await openMergePdfFrom('/tools/pdf')

    dropFiles('scan.pdf', 'report.pdf')
    await screen.findByRole('status')
    expect(fileNames()).toEqual(['scan.pdf', 'report.pdf'])

    expect(screen.getByRole('button', { name: 'Back to PDF' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to PDF' }))
    expect(await screen.findByRole('heading', { name: 'PDF' })).toBeTruthy()
  })
})

describe('START-13 criterion 4: the mouse back button, Alt+Left and Cmd+[ do what Back does', () => {
  it('START-13 criterion 4: each goes back from a tool', async () => {
    const shortcuts: [string, () => boolean][] = [
      ['mouse back button', () => fireEvent.mouseUp(window, { button: 3 })],
      ['Alt+Left', () => fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true })],
      ['Cmd+[', () => fireEvent.keyDown(window, { key: '[', metaKey: true })],
    ]
    for (const [label, press] of shortcuts) {
      await openMergePdfFrom('/tools/pdf')
      press()
      expect(await screen.findByRole('heading', { name: 'PDF' }), label).toBeTruthy()
    }
  })

  it('START-13 criterion 4: does nothing where there is no Back, and leaves the web view alone', async () => {
    resetStores()
    renderApp('/queue')
    await screen.findByRole('heading', { level: 1 })

    expect(fireEvent.mouseUp(window, { button: 3 })).toBe(false)
    expect(fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true })).toBe(false)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Queue')
  })
})
