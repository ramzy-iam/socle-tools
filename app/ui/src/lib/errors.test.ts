import { describe, expect, it } from 'vitest'
import { ERROR_CODES, errorArgs, errorMessageKey } from './errors'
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
      'options-invalid',
      'file-kind-not-accepted',
      'unknown-tool',
      'job-no-files',
      'job-unknown',
      'job-failed',
      'too-many-paths',
      'classify-failed',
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

describe("FND-08 criterion 3: an engine error code is shown with its Fluent message in the user's language", () => {
  it('shows the message of the code in French and in English', () => {
    const error = { code: 'file-not-regular', args: {} }
    const fr = createTranslator('fr')
    const en = createTranslator('en')

    expect(fr.t(errorMessageKey(error.code), errorArgs(error, 'report.pdf'))).toBe(
      "report.pdf n'est pas un fichier que Socle Tools peut traiter. Choisissez un fichier plutôt qu'un dossier ou un périphérique.",
    )
    expect(en.t(errorMessageKey(error.code), errorArgs(error, 'report.pdf'))).toBe(
      'report.pdf is not a file Socle Tools can work on. Choose a file rather than a folder or a device.',
    )
  })

  it('shows the general message, in French, for a code it does not know', () => {
    expect(createTranslator('fr').t(errorMessageKey('no-such-code'))).toBe(
      "Un problème est survenu. Réessayez, et signalez-le s'il persiste.",
    )
  })
})

function messageIds(source: string): string[] {
  return [...source.matchAll(/^([a-zA-Z][\w-]*) =/gm)].map((match) => match[1] as string)
}
