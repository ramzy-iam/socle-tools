import { describe, expect, it } from 'vitest'
import { ERROR_CODES } from './errors'
import { LOCALE_CODES, LOCALES } from './i18n/locales'
import { createTranslator } from './i18n/messages'

const INTERNAL_TOOLS = ['ffmpeg', 'yt-dlp', 'qpdf']

describe('criterion JOB-05: every engine error code has a translated message, in plain words', () => {
  it('shows an English and a French message for every engine error code', () => {
    for (const locale of LOCALE_CODES) {
      const translator = createTranslator(locale)
      for (const code of ERROR_CODES) {
        const key = `error-${code}`
        expect(translator.t(key, { name: 'report.pdf' }), `${locale} is missing ${key}`).not.toBe(key)
      }
      expect(translator.t('error-unknown')).not.toBe('error-unknown')
    }
  })

  it('has no translated error message without a code', () => {
    const expected = ERROR_CODES.map((code) => `error-${code}`).sort()
    for (const locale of LOCALE_CODES) {
      const translated = messageIds(LOCALES[locale].source)
        .filter((id) => id.startsWith('error-') && id !== 'error-unknown')
        .sort()
      expect(translated, `${locale} has an error message without a code`).toEqual(expected)
    }
  })

  it('never names an internal tool in a message', () => {
    for (const locale of LOCALE_CODES) {
      const translator = createTranslator(locale)
      for (const code of ERROR_CODES) {
        const message = translator.t(`error-${code}`, { name: 'report.pdf' }).toLowerCase()
        for (const tool of INTERNAL_TOOLS) {
          expect(message).not.toContain(tool)
        }
      }
    }
  })
})

describe('criterion 3: an engine error code is shown with its Fluent message', () => {
  it('has a message in English and French for every code the engine can emit', () => {
    const engineCodes = [
      'file-unreadable',
      'path-not-local',
      'file-not-regular',
      'operation-duplicate',
      'output-create-failed',
      'output-name-invalid',
      'folder-unavailable',
      'operation-panicked',
      'cancelled',
    ]

    for (const code of engineCodes) {
      expect(ERROR_CODES, `the interface does not list ${code}`).toContain(code)
      for (const locale of LOCALE_CODES) {
        const translator = createTranslator(locale)
        const message = translator.t(`error-${code}`, { name: 'report.pdf' })
        expect(message, `${locale} is missing error-${code}`).not.toBe(`error-${code}`)
      }
    }
  })
})

function messageIds(source: string): string[] {
  return [...source.matchAll(/^([a-zA-Z][\w-]*) =/gm)].map((match) => match[1] as string)
}
