import type { Translator } from './i18n/messages'

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const

/** Decimal units in the user's language, for every size the interface shows. */
export function formatBytes(bytes: number, translator: Translator): string {
  let value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0
  let unit = 0
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000
    unit += 1
  }
  if (unit === 0) {
    return `${translator.number(value, { maximumFractionDigits: 0 })} ${translator.t('unit-byte')}`
  }
  return translator.number(value, {
    style: 'unit',
    unit: UNITS[unit],
    unitDisplay: 'short',
    maximumFractionDigits: value < 10 ? 1 : 0,
  })
}
