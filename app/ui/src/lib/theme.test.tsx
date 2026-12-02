import { act, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { setSystemTheme } from '@/test/setup'
import { DEFAULT_SETTINGS, useSettingsStore } from './stores/settings'
import { useApplyTheme } from './theme'

function ThemeProbe() {
  useApplyTheme()
  return null
}

describe('criterion 3: System follows the system theme, Light and Dark force it', () => {
  it('follows the system with System and forces the choice with Light and Dark', () => {
    setSystemTheme(true)
    useSettingsStore.getState().hydrate({ ...DEFAULT_SETTINGS, theme: 'system' })
    render(<ThemeProbe />)
    expect(document.documentElement.dataset.theme).toBe('dark')

    act(() => {
      setSystemTheme(false)
    })
    expect(document.documentElement.dataset.theme).toBe('light')

    act(() => {
      useSettingsStore.getState().setTheme('dark')
    })
    expect(document.documentElement.dataset.theme).toBe('dark')

    act(() => {
      useSettingsStore.getState().setTheme('system')
    })
    expect(document.documentElement.dataset.theme).toBe('light')

    act(() => {
      setSystemTheme(true)
    })
    expect(document.documentElement.dataset.theme).toBe('dark')

    act(() => {
      useSettingsStore.getState().setTheme('light')
    })
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
