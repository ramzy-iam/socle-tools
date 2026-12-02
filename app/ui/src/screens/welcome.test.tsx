import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import motionDarkSource from '@/assets/brand/animated-on-dark.svg?raw'
import { api } from '@/lib/api/api'
import { setSystemTheme } from '@/test/setup'
import { renderApp, resetStores } from '@/test/render-app'

const HEADLINE = 'Everyday files, done on your computer.'
const ANIMATION = 'The Socle mark: the block falls and the pink cornerstone rises to hold it'
const HOME_GREETING = /^(Good morning|Good afternoon|Good evening)$/

describe('criterion 1: a first launch plays the Socle animation and shows the lockup, one sentence and three promises', () => {
  it('shows the animation with a Replay button, the lockup, one sentence and the three promises', async () => {
    resetStores({ welcomeSeen: false })
    renderApp('/')

    expect(await screen.findByRole('heading', { name: HEADLINE })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Socle Tools' })).toBeTruthy()
    expect(
      screen.getByText(
        'Compress, convert and merge PDFs, images and videos. Free, open source, and yours to keep.',
      ),
    ).toBeTruthy()

    for (const promise of [
      'Your files never leave this computer',
      'Originals are never changed',
      'Works offline, no account',
    ]) {
      expect(screen.getByText(promise)).toBeTruthy()
    }

    const animation = screen.getByRole('img', { name: ANIMATION })
    expect(animation.getAttribute('src')).toContain('animated-on-light')

    const replay = screen.getByRole('button', { name: 'Replay' })
    fireEvent.click(replay)
    expect(screen.getByRole('img', { name: ANIMATION })).not.toBe(animation)
  })
})

describe('criterion 2: the language menu sits in the top-right corner before anything else needs reading', () => {
  it('comes before the welcome text and switches the whole screen to French', async () => {
    resetStores({ welcomeSeen: false })
    renderApp('/')

    const trigger = await screen.findByRole('button', { name: 'Language: English' })
    const heading = screen.getByRole('heading', { name: HEADLINE })
    expect(
      trigger.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    fireEvent.click(trigger)
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'English',
      'Français',
    ])
    expect(screen.getByText('More languages are added as translations are ready.')).toBeTruthy()

    fireEvent.click(screen.getByRole('option', { name: 'Français' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Vos fichiers du quotidien, traités sur votre ordinateur.',
      }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Langue : Français' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Passer au thème sombre' })).toBeTruthy()
  })
})

describe('criterion 2: a light/dark toggle next to the language menu starts on the system theme and saves the choice', () => {
  it('starts on light with the moon and switches the whole app to dark', async () => {
    resetStores({ welcomeSeen: false, theme: 'system' })
    renderApp('/')

    const toggle = await screen.findByRole('button', { name: 'Switch to dark theme' })
    expect(toggle.querySelector('svg')?.getAttribute('class')).toContain('lucide-moon')

    fireEvent.click(toggle)

    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeTruthy()
    expect(toggle.querySelector('svg')?.getAttribute('class')).toContain('lucide-sun')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('img', { name: ANIMATION }).getAttribute('src')).toContain(
      'animated-on-dark',
    )
    await waitFor(async () => {
      expect((await api.get_settings()).theme).toBe('dark')
    })
  })

  it('starts on dark when System resolves to dark and switches the app back to light', async () => {
    setSystemTheme(true)
    resetStores({ welcomeSeen: false, theme: 'system' })
    renderApp('/')

    const toggle = await screen.findByRole('button', { name: 'Switch to light theme' })
    expect(toggle.querySelector('svg')?.getAttribute('class')).toContain('lucide-sun')
    expect(document.documentElement.dataset.theme).toBe('dark')

    fireEvent.click(toggle)

    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeTruthy()
    expect(toggle.querySelector('svg')?.getAttribute('class')).toContain('lucide-moon')
    expect(document.documentElement.dataset.theme).toBe('light')
    await waitFor(async () => {
      expect((await api.get_settings()).theme).toBe('light')
    })
  })

  it('sits right of the language menu and names its action in a tooltip on focus', async () => {
    resetStores({ welcomeSeen: false })
    renderApp('/')

    const language = await screen.findByRole('button', { name: 'Language: English' })
    const toggle = screen.getByRole('button', { name: 'Switch to dark theme' })
    expect(language.parentElement?.nextElementSibling).toBe(toggle)
    expect(toggle.tagName).toBe('BUTTON')
    expect(toggle.getAttribute('type')).toBe('button')
    expect(toggle.className).toContain('focus-visible:ring-2')

    fireEvent.focus(toggle)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip.textContent).toBe('Switch to dark theme')
  })
  it('is framed with a border and a soft background in both themes', async () => {
    resetStores({ welcomeSeen: false, theme: 'system' })
    renderApp('/')

    const frame = ['border', 'border-input', 'bg-card', 'hover:border-border-strong', 'hover:bg-muted']
    const toggle = await screen.findByRole('button', { name: 'Switch to dark theme' })
    for (const className of frame) {
      expect(toggle.classList.contains(className)).toBe(true)
    }

    fireEvent.click(toggle)

    const darkToggle = await screen.findByRole('button', { name: 'Switch to light theme' })
    expect(document.documentElement.dataset.theme).toBe('dark')
    for (const className of frame) {
      expect(darkToggle.classList.contains(className)).toBe(true)
    }
  })
})

describe('criterion 3: "Get started" reaches Home and the welcome does not appear again', () => {
  it('marks the welcome as seen, opens Home and skips the welcome on the next launch', async () => {
    resetStores({ welcomeSeen: false })
    const first = renderApp('/')

    await screen.findByRole('heading', { name: HEADLINE })
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }))

    expect(await screen.findByRole('heading', { name: HOME_GREETING })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: HEADLINE })).toBeNull()

    await waitFor(async () => {
      expect((await api.get_settings()).welcomeSeen).toBe(true)
    })
    first.unmount()

    renderApp('/')
    expect(await screen.findByRole('heading', { name: HOME_GREETING })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: HEADLINE })).toBeNull()
  })
})

describe('criterion 4: dark mode uses the dark panel and the dark animation', () => {
  it('shows the dark animation when the system is dark', async () => {
    setSystemTheme(true)
    resetStores({ welcomeSeen: false })
    renderApp('/')

    const animation = await screen.findByRole('img', { name: ANIMATION })
    expect(animation.getAttribute('src')).toContain('animated-on-dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('draws the dark animation without a solid background behind the mark', () => {
    const rects = motionDarkSource.match(/<rect\b[^>]*>/g) ?? []
    const backgroundRects = rects.filter(
      (rect) => /width="456"/.test(rect) && /height="336"/.test(rect),
    )

    expect(backgroundRects).toEqual([])
    expect(motionDarkSource).not.toContain('fill="#0B4F4A"')
  })
})
