import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import motionDarkSource from '@/assets/brand/animated-on-dark.svg?raw'
import motionLightSource from '@/assets/brand/animated-on-light.svg?raw'
import { api, type Settings } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { DEFAULT_SETTINGS, useSettingsStore } from '@/lib/stores/settings'
import { setSystemTheme } from '@/test/setup'
import { renderApp, resetStores } from '@/test/render-app'

const HEADLINE = 'Everyday files, done on your computer.'
const ANIMATION = 'The Socle mark: the block falls and the pink cornerstone rises to hold it'
const HOME_GREETING = /^(Good morning|Good afternoon|Good evening)$/
// Vitest stubs CSS modules, so ?raw imports come back empty; read the file as a11y.test.tsx does.
const stylesCss = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')

function dropFiles(...names: string[]): void {
  const paths = names.map((name) => `C:\\Users\\you\\Documents\\${name}`)
  act(() => {
    mockApi.simulateFileDrag({ type: 'enter' })
    mockApi.simulateFileDrag({ type: 'drop', paths })
  })
}

function cssRules(source: string): string[] {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+\{[^{}]*\}/g) ?? []
}

function selectorOf(rule: string): string {
  return rule.slice(0, rule.indexOf('{'))
}

function bodyOf(rule: string): string {
  return rule.slice(rule.indexOf('{'))
}

function deferSettings() {
  let resolve: (value: Settings) => void = () => {}
  const settings = new Promise<Settings>((done) => {
    resolve = done
  })
  const getSettings = vi.spyOn(api, 'get_settings').mockReturnValueOnce(settings)
  return { resolve, getSettings }
}

function recordAddedText(): { text: string[]; observer: MutationObserver } {
  const text: string[] = []
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') {
        text.push(record.target.textContent ?? '')
        continue
      }
      for (const node of record.addedNodes) {
        text.push(node.textContent ?? '')
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true, characterData: true })
  return { text, observer }
}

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

  it('plays the animation once, in both the light and dark versions', () => {
    for (const source of [motionLightSource, motionDarkSource]) {
      expect(source).toContain('animation-iteration-count: 1')
      expect(source).not.toContain('infinite')
      expect(source).not.toContain('indefinite')
    }
  })

  it('draws the brand gradient on the welcome panel only', async () => {
    const gradientRules = cssRules(stylesCss).filter((rule) => bodyOf(rule).includes('gradient('))

    expect(gradientRules.length).toBeGreaterThan(0)
    for (const rule of gradientRules) {
      expect(selectorOf(rule)).toContain('.welcome-stage')
    }

    resetStores({ welcomeSeen: false })
    renderApp('/')
    await screen.findByRole('heading', { name: HEADLINE })
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }))
    await screen.findByRole('heading', { name: HOME_GREETING })

    expect(document.querySelector('.welcome-stage')).toBeNull()
  })
})

describe('criterion 2: the language menu sits in the top-right corner before anything else needs reading', () => {
  it('comes before the welcome text and switches the whole screen to French', async () => {
    resetStores({ welcomeSeen: false })
    renderApp('/')

    const trigger = await screen.findByRole('button', { name: 'Language: English' })
    const heading = screen.getByRole('heading', { name: HEADLINE })
    expect(trigger.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(trigger)
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['English', 'Français'])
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
    expect(screen.getByRole('img', { name: ANIMATION }).getAttribute('src')).toContain('animated-on-dark')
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

  it('dropping files on the welcome opens the tools for those files and skips the welcome on the next launch', async () => {
    resetStores({ welcomeSeen: false })
    const first = renderApp('/')

    await screen.findByRole('heading', { name: HEADLINE })
    dropFiles('scan.pdf', 'report.pdf')

    expect(await screen.findByRole('heading', { name: 'What do you want to do?' })).toBeTruthy()
    expect(screen.getByText('2 files ready')).toBeTruthy()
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

describe('criterion 3: the welcome shows on a first launch without Home appearing first', () => {
  it('shows nothing until the settings are loaded, then the welcome, never Home', async () => {
    resetStores({ welcomeSeen: false })
    useSettingsStore.setState({ settings: DEFAULT_SETTINGS, hydrated: false })
    const { resolve, getSettings } = deferSettings()
    const { text, observer } = recordAddedText()

    renderApp('/')
    expect(screen.queryByRole('heading')).toBeNull()

    resolve({ ...DEFAULT_SETTINGS, welcomeSeen: false })
    expect(await screen.findByRole('heading', { name: HEADLINE })).toBeTruthy()

    expect(text.some((entry) => HOME_GREETING.test(entry))).toBe(false)

    observer.disconnect()
    getSettings.mockRestore()
  })

  it('opens Home directly once the welcome has been seen', async () => {
    resetStores({ welcomeSeen: false })
    useSettingsStore.setState({ settings: DEFAULT_SETTINGS, hydrated: false })
    const { resolve, getSettings } = deferSettings()
    const { text, observer } = recordAddedText()

    renderApp('/')
    resolve({ ...DEFAULT_SETTINGS, welcomeSeen: true })

    expect(await screen.findByRole('heading', { name: HOME_GREETING })).toBeTruthy()
    expect(text.some((entry) => entry.includes(HEADLINE))).toBe(false)

    observer.disconnect()
    getSettings.mockRestore()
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
    const backgroundRects = rects.filter((rect) => /width="456"/.test(rect) && /height="336"/.test(rect))

    expect(backgroundRects).toEqual([])
    expect(motionDarkSource).not.toContain('fill="#0B4F4A"')
  })

  it('gives the panel a dark version', () => {
    const darkRule = cssRules(stylesCss).find((rule) => {
      const selector = selectorOf(rule)
      return selector.includes("[data-theme='dark']") && selector.includes('.welcome-stage')
    })

    expect(darkRule).toBeDefined()
    expect(bodyOf(darkRule ?? '')).toContain('gradient(')
  })
})
