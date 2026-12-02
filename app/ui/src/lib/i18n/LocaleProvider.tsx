import { useEffect, useMemo, type ReactNode } from 'react'
import { useSettingsStore } from '../stores/settings'
import { LocaleContext } from './context'
import { createTranslator, resolveLocale, type Translator } from './messages'

interface LocaleProviderProps {
  children: ReactNode
  translator?: Translator
}

export function LocaleProvider({ children, translator }: LocaleProviderProps) {
  const language = useSettingsStore((state) => state.settings.language)
  const systemLanguage = useSettingsStore((state) => state.settings.systemLanguage)

  const value = useMemo(
    () => translator ?? createTranslator(resolveLocale(language, systemLanguage)),
    [language, systemLanguage, translator],
  )

  useEffect(() => {
    document.documentElement.lang = value.locale
    document.documentElement.dir = value.direction
    document.title = value.t('app-name')
  }, [value])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
