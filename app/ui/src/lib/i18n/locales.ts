import enSource from '../../../../../locales/en/main.ftl?raw'
import esSource from '../../../../../locales/es/main.ftl?raw'
import frSource from '../../../../../locales/fr/main.ftl?raw'
import idSource from '../../../../../locales/id/main.ftl?raw'
import ptBrSource from '../../../../../locales/pt-BR/main.ftl?raw'

export type LocaleCode = 'en' | 'es' | 'fr' | 'id' | 'pt-BR'

export interface LocaleDefinition {
  readonly name: string
  readonly direction: 'ltr' | 'rtl'
  readonly source: string
}

// Languages are listed by their own name, from the folders present in locales/.
export const LOCALES: Record<LocaleCode, LocaleDefinition> = {
  en: { name: 'English', direction: 'ltr', source: enSource },
  es: { name: 'Español', direction: 'ltr', source: esSource },
  fr: { name: 'Français', direction: 'ltr', source: frSource },
  id: { name: 'Bahasa Indonesia', direction: 'ltr', source: idSource },
  'pt-BR': { name: 'Português (Brasil)', direction: 'ltr', source: ptBrSource },
}

export const DEFAULT_LOCALE: LocaleCode = 'en'

export const LOCALE_CODES = Object.keys(LOCALES) as LocaleCode[]

export function isLocale(value: string | null | undefined): value is LocaleCode {
  return value !== null && value !== undefined && Object.hasOwn(LOCALES, value)
}
