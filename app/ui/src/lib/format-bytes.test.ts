import { describe, expect, it } from 'vitest'
import { formatBytes } from './format-bytes'
import { createTranslator } from './i18n/messages'

describe("FND-08 criterion 4: a size reads in the user's language", () => {
  it('shows 1 536 000 000 bytes as 1,5 Go in French and 1.5 GB in English', () => {
    // Intl puts a narrow no-break space (U+202F) between the number and the unit in French.
    expect(formatBytes(1_536_000_000, createTranslator('fr'))).toBe('1,5 Go')
    expect(formatBytes(1_536_000_000, createTranslator('en'))).toBe('1.5 GB')
  })
})

describe('the shared formatter uses decimal units for every size', () => {
  it('keeps one decimal below ten and none above, down to bytes and zero', () => {
    const en = createTranslator('en')
    expect(formatBytes(999, en)).toBe('999 B')
    expect(formatBytes(4_900_000, en)).toBe('4.9 MB')
    expect(formatBytes(21_000_000, en)).toBe('21 MB')
    expect(formatBytes(1_900_000_000, en)).toBe('1.9 GB')
    expect(formatBytes(0, en)).toBe('0 B')
  })
})
