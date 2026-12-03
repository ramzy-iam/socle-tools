import { act, fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@/lib/api/mock'
import { renderApp, resetStores } from '@/test/render-app'

const GREETING = /^(Good morning|Good afternoon|Good evening)$/

async function homeField() {
  return screen.findByRole('combobox', { name: 'What do you want to do?' })
}

describe('START-03 criterion 1: Home is one place to start', () => {
  it('shows a greeting, the drop card, the field, four shortcuts and Browse all tools', async () => {
    resetStores()
    renderApp('/')

    expect(await screen.findByRole('heading', { name: GREETING })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Drop your files here' })).toBeTruthy()
    expect(await homeField()).toBeTruthy()

    const tasks = screen.getByRole('group', { name: 'Common tasks' })
    expect(within(tasks).getAllByRole('link')).toHaveLength(4)
    expect(screen.getByRole('link', { name: 'Browse all tools' })).toBeTruthy()
  })

  it('lists every category of this version in the sidebar', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    const mainNav = screen.getByRole('navigation', { name: 'Main' })
    const categories = within(mainNav)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/tools/'))
      .map((link) => link.textContent)

    expect(categories).toEqual(['PDF', 'Images', 'Video and audio'])
  })

  it('opens Download video from Home under the Video category', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    const shortcut = screen.getByRole('link', { name: 'Save a video from a link' })
    expect(shortcut.getAttribute('href')).toBe('/tools/video/download-video')

    fireEvent.click(shortcut)

    expect(await screen.findByRole('heading', { name: 'Download video' })).toBeTruthy()
    const mainNav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(mainNav).getByRole('link', { name: 'Video and audio' }).getAttribute('aria-current')).toBe(
      'page',
    )
  })
})

describe('START-03 criterion 2: typing everyday words finds the right tool', () => {
  it('matches everyday words by name, description and keywords', async () => {
    const cases: [string, string][] = [
      ['smaller', 'Compress PDF'],
      ['heic', 'Convert images'],
      ['iphone', 'Convert images'],
      ['whatsapp', 'Compress video'],
    ]

    for (const [word, tool] of cases) {
      resetStores()
      const { unmount } = renderApp('/')
      const input = await homeField()

      fireEvent.change(input, { target: { value: word } })

      const [first] = await screen.findAllByRole('option')
      expect(first.textContent).toContain(tool)
      unmount()
    }
  })

  it('lists the matches by name and description and opens one with arrows and Enter', async () => {
    resetStores()
    renderApp('/')
    const input = await homeField()

    fireEvent.change(input, { target: { value: 'smaller' } })

    const first = await screen.findByRole('option', { name: /Compress PDF/ })
    expect(first.textContent).toContain('Smaller for email')
    expect(screen.getAllByRole('option').length).toBeGreaterThan(1)

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: /Compress images/ }).getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Compress images' })).toBeTruthy()
  })

  it('finds tools with everyday French words', async () => {
    resetStores({ language: 'fr' })
    renderApp('/')
    const input = await screen.findByRole('combobox', { name: 'Que voulez-vous faire ?' })

    const cases: [string, string][] = [
      ['reduire', 'Compresser un PDF'],
      ['whatsapp', 'Compresser une vidéo'],
    ]

    for (const [word, tool] of cases) {
      fireEvent.change(input, { target: { value: word } })

      const options = await screen.findAllByRole('option')
      expect(options[0].textContent).toContain(tool)
      expect(options.map((option) => option.textContent).join(' ')).toContain(tool)
    }
  })

  it('marks the active result with one Enter key box', async () => {
    resetStores()
    renderApp('/')
    const input = await homeField()

    fireEvent.change(input, { target: { value: 'smaller' } })

    const options = await screen.findAllByRole('option')
    const [active] = options.filter((option) => option.getAttribute('aria-selected') === 'true')
    const keys = active.querySelectorAll('kbd')

    expect(keys).toHaveLength(1)
    expect(keys[0].textContent).toBe('↵')
    for (const option of options.filter((option) => option !== active)) {
      expect(option.querySelectorAll('kbd')).toHaveLength(0)
    }
  })
})

describe('START-04: the drop card reacts to a file drag', () => {
  it('lights the drop card while files are dragged over the window and turns it off when they leave', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    const card = screen.getByRole('heading', { name: 'Drop your files here' }).closest('section')
    expect(card?.getAttribute('data-dragging')).toBe('false')

    act(() => {
      mockApi.simulateFileDrag({ type: 'enter' })
    })
    expect(card?.getAttribute('data-dragging')).toBe('true')

    act(() => {
      mockApi.simulateFileDrag({ type: 'leave' })
    })
    expect(card?.getAttribute('data-dragging')).toBe('false')
  })
})

describe('START-03 criterion 4: Back returns where a tool was opened from', () => {
  it('names Home when the tool came from the Home field', async () => {
    resetStores()
    renderApp('/')
    const input = await homeField()

    fireEvent.change(input, { target: { value: 'merge' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('heading', { name: 'Merge PDF' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))

    expect(await screen.findByRole('heading', { name: GREETING })).toBeTruthy()
  })

  it('names Home when the tool came from a shortcut', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    fireEvent.click(screen.getByRole('link', { name: 'Make a PDF smaller' }))

    expect(await screen.findByRole('heading', { name: 'Compress PDF' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))

    expect(await screen.findByRole('heading', { name: GREETING })).toBeTruthy()
  })
})
