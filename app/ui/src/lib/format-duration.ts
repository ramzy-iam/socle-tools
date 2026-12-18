import type { Translator } from './i18n/messages'

/** A duration in the user's language: "42 s", "3 min", "3 min 42 s". */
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
