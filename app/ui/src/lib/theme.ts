import { useEffect, useState } from 'react'
import type { Theme } from './api/api'
import { useSettingsStore } from './stores/settings'

export type ResolvedTheme = 'light' | 'dark'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function resolveTheme(theme: Theme, prefersDark: boolean): ResolvedTheme {
  if (theme === 'system') {
    return prefersDark ? 'dark' : 'light'
  }
  return theme
}

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches
}

export function applyTheme(theme: Theme): ResolvedTheme {
  const resolved = resolveTheme(theme, systemPrefersDark())
  document.documentElement.dataset.theme = resolved
  return resolved
}

function watchSystemTheme(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY)
  query.addEventListener('change', onChange)
  return () => {
    query.removeEventListener('change', onChange)
  }
}

export function useResolvedTheme(): ResolvedTheme {
  const theme = useSettingsStore((state) => state.settings.theme)
  const [prefersDark, setPrefersDark] = useState(systemPrefersDark)

  useEffect(() => {
    if (theme !== 'system') {
      return
    }
    return watchSystemTheme(() => {
      setPrefersDark(systemPrefersDark())
    })
  }, [theme])

  return resolveTheme(theme, prefersDark)
}

export function useApplyTheme(): void {
  const theme = useSettingsStore((state) => state.settings.theme)

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') {
      return
    }
    return watchSystemTheme(() => {
      applyTheme('system')
    })
  }, [theme])
}
