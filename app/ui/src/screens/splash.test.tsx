import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSplashStore } from '@/lib/stores/splash'
import { renderApp, resetStores } from '@/test/render-app'
import { setReducedMotion, setSystemTheme } from '@/test/setup'

const HOME_FIELD = 'Drop your files here'

function startLaunch(overrides: Parameters<typeof resetStores>[0] = {}): void {
  resetStores(overrides)
  useSplashStore.setState({ phase: 'pending' })
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('START-11 criterion 1: every launch, the first included, opens on the splash', () => {
  it('START-11 criterion 1: shows the animated logo, not the welcome, once the welcome was closed', async () => {
    startLaunch({ welcomeSeen: true })
    renderApp('/')

    const logo = await screen.findByRole('img', { name: 'Socle Tools' })
    expect(logo.getAttribute('src')).toContain('animated-tools-on-light')
    expect(screen.queryByRole('heading', { name: 'Everyday files, done on your computer.' })).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('START-11 criterion 1: follows the dark theme', async () => {
    setSystemTheme(true)
    startLaunch({ welcomeSeen: true, theme: 'system' })
    renderApp('/')

    const logo = await screen.findByRole('img', { name: 'Socle Tools' })
    expect(logo.getAttribute('src')).toContain('animated-tools-on-dark')
  })

  it('START-11 criterion 1: on the first launch plays the splash, then the welcome, then Home after Get started', async () => {
    startLaunch({ welcomeSeen: false })
    renderApp('/')

    const logo = await screen.findByRole('img', { name: 'Socle Tools' })
    expect(logo.getAttribute('src')).toContain('animated-tools-on-light')
    expect(screen.queryByRole('heading', { name: 'Everyday files, done on your computer.' })).toBeNull()

    act(() => {
      vi.advanceTimersByTime(3100)
    })
    expect(
      await screen.findByRole('heading', { name: 'Everyday files, done on your computer.' }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Get started' }))

    expect(await screen.findByText(HOME_FIELD)).toBeTruthy()
  })
})

describe('START-11 criterion 2: after about 2.8 s it fades out to Home and cannot be skipped', () => {
  it('START-11 criterion 2: ignores clicks and keys, fades at 2.8 s and shows Home', async () => {
    startLaunch({ welcomeSeen: true })
    renderApp('/')
    await screen.findByRole('img', { name: 'Socle Tools' })

    fireEvent.click(document.body)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'Enter' })
    act(() => {
      vi.advanceTimersByTime(2700)
    })
    const splash = document.querySelector('.splash')
    expect(splash?.getAttribute('data-leaving')).toBe('false')

    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(splash?.getAttribute('data-leaving')).toBe('true')
    expect(screen.queryByText(HOME_FIELD)).toBeNull()

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(await screen.findByText(HOME_FIELD)).toBeTruthy()
  })
})

describe('START-11 criterion 3: with reduced motion the logo appears without animation', () => {
  it('START-11 criterion 3: shows the still logo and no corner marks', async () => {
    setReducedMotion(true)
    startLaunch({ welcomeSeen: true })
    renderApp('/')

    const logo = await screen.findByRole('img', { name: 'Socle Tools' })
    expect(logo.getAttribute('src')).not.toContain('animated')
    expect(document.querySelector('.splash-frame')).toBeNull()
  })
})
