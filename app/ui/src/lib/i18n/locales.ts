import enSource from '../../../../../locales/en/main.ftl?raw'
import frSource from '../../../../../locales/fr/main.ftl?raw'

export type LocaleCode = 'en' | 'fr'

export interface LocaleDefinition {
  readonly name: string
  readonly direction: 'ltr' | 'rtl'
  readonly source: string
}

// Languages are listed by their own name, from the folders present in locales/.
export const LOCALES: Record<LocaleCode, LocaleDefinition> = {
  en: { name: 'English', direction: 'ltr', source: enSource },
  fr: { name: 'Français', direction: 'ltr', source: frSource },
}

export const DEFAULT_LOCALE: LocaleCode = 'en'

export const LOCALE_CODES = Object.keys(LOCALES) as LocaleCode[]

export function isLocale(value: string | null | undefined): value is LocaleCode {
  return value !== null && value !== undefined && Object.hasOwn(LOCALES, value)
}
