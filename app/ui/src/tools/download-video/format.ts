import type { Translator } from '@/lib/i18n/messages'

export function formatDuration(seconds: number | null, translator: Translator): string {
  if (seconds === null) {
    return translator.t('download-duration-unknown')
  }
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  if (minutes === 0) {
    return translator.t('duration-seconds', { seconds: rest })
  }
  if (rest === 0) {
    return translator.t('duration-minutes', { minutes })
  }
  return translator.t('duration-minutes-seconds', { minutes, seconds: rest })
}

/** Clock form for the thumbnail badge, where the long duration would not fit. */
export function formatTimestamp(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return `${minutes}:${String(rest).padStart(2, '0')}`
}
