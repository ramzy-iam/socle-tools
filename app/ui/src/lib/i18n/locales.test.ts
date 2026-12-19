import { describe, expect, it } from 'vitest'
import { isLocale, LOCALE_CODES } from './locales'
import { resolveLocale } from './messages'

describe('security: only the locales the app ships are accepted', () => {
  it('does not treat an inherited property as a locale', () => {
    for (const value of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(isLocale(value), value).toBe(false)
    }
    for (const code of LOCALE_CODES) {
      expect(isLocale(code), code).toBe(true)
    }
    expect(isLocale(null)).toBe(false)
    expect(isLocale(undefined)).toBe(false)
  })
})

describe('criterion 1: the saved choice wins, then the system language, then English', () => {
  it('falls back to the system language when no choice is saved, and to English when it is unsupported', () => {
    expect(resolveLocale(null, 'fr')).toBe('fr')
    expect(resolveLocale(null, 'de')).toBe('en')
    expect(resolveLocale(null, null)).toBe('en')
    expect(resolveLocale('en', 'fr')).toBe('en')
    expect(resolveLocale('constructor', 'en')).toBe('en')
  })
})

describe('START-08: Spanish, Brazilian Portuguese and Indonesian follow the system language', () => {
  it('gives a Portuguese system Brazilian Portuguese whatever its region', () => {
    expect(resolveLocale(null, 'pt-BR')).toBe('pt-BR')
    expect(resolveLocale(null, 'pt-PT')).toBe('pt-BR')
    expect(resolveLocale(null, 'pt')).toBe('pt-BR')
    expect(resolveLocale(null, 'es-MX')).toBe('es')
    expect(resolveLocale(null, 'id-ID')).toBe('id')
  })
})
