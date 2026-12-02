import { FluentBundle, FluentResource } from '@fluent/bundle'
import { negotiateLanguages } from '@fluent/langneg'
import { DEFAULT_LOCALE, isLocale, LOCALE_CODES, LOCALES, type LocaleCode } from './locales'

export type MessageArgs = Record<string, string | number>

export interface Translator {
  readonly locale: LocaleCode
  readonly direction: 'ltr' | 'rtl'
  t(id: string, args?: MessageArgs): string
  number(value: number, options?: Intl.NumberFormatOptions): string
}

export function negotiateLocale(requested: readonly string[]): LocaleCode {
  const [best] = negotiateLanguages(requested, LOCALE_CODES, {
    defaultLocale: DEFAULT_LOCALE,
    strategy: 'filtering',
  })
  return isLocale(best) ? best : DEFAULT_LOCALE
}

/** The saved choice wins; otherwise the language the system reports, then English. */
export function resolveLocale(choice: string | null, systemLanguage: string | null): LocaleCode {
  if (isLocale(choice)) {
    return choice
  }
  if (systemLanguage === null || systemLanguage === '') {
    return DEFAULT_LOCALE
  }
  return negotiateLocale([systemLanguage])
}

export function createTranslator(
  locale: LocaleCode,
  sources: Partial<Record<LocaleCode, string>> = {},
): Translator {
  const bundle = new FluentBundle(locale, { useIsolating: false })
  bundle.addResource(new FluentResource(sources[locale] ?? LOCALES[locale].source))
  if (locale !== DEFAULT_LOCALE) {
    // English comes second so a key missing from this language still shows a text.
    bundle.addResource(new FluentResource(sources[DEFAULT_LOCALE] ?? LOCALES[DEFAULT_LOCALE].source))
  }

  const numberFormat = new Intl.NumberFormat(locale)

  return {
    locale,
    direction: LOCALES[locale].direction,
    t(id, args) {
      const message = bundle.getMessage(id)
      if (!message || message.value === null) {
        return id
      }
      const errors: Error[] = []
      return bundle.formatPattern(message.value, args, errors)
    },
    number(value, options) {
      return options ? new Intl.NumberFormat(locale, options).format(value) : numberFormat.format(value)
    },
  }
}
