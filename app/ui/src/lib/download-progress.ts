import type { JobItem } from './api/api'
import { formatBytes } from './format-bytes'
import { formatDuration } from './format-duration'
import type { Translator } from './i18n/messages'

/** The "<speed> · <time> left" line of a running download, or null when there is nothing to say. */
export function downloadDetail(item: JobItem | undefined, translator: Translator): string | null {
  if (!item || item.finishing) {
    return null
  }
  const parts: string[] = []
  if (item.speed !== null) {
    parts.push(translator.t('download-speed', { speed: formatBytes(item.speed, translator) }))
  }
  if (item.eta !== null) {
    parts.push(translator.t('download-time-left', { time: formatDuration(item.eta, translator) }))
  }
  return parts.length > 0 ? parts.join(' · ') : null
}
