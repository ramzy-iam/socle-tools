import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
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
})
