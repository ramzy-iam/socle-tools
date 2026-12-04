import type { DownloadQuality } from '@/lib/api/api'

const QUALITY_LABEL_KEYS: Record<number, string> = {
  2160: 'quality-4k',
  1440: 'quality-2k',
  1080: 'quality-full-hd',
  720: 'quality-hd',
  480: 'quality-sd',
}

export function qualityLabelKey(height: number): string | null {
  return QUALITY_LABEL_KEYS[height] ?? null
}

/** Highest resolution first, audio only last, whatever order the site returns. */
export function sortQualities(qualities: readonly DownloadQuality[]): DownloadQuality[] {
  const videos = qualities
    .filter((quality) => quality.height !== null)
    .sort((left, right) => (right.height ?? 0) - (left.height ?? 0))
  const audio = qualities.filter((quality) => quality.height === null)
  return [...videos, ...audio]
}

/** Best quality up to Full HD; a video that offers none falls back to its lowest resolution. */
export function recommendedQualityId(qualities: readonly DownloadQuality[]): string | null {
  const videos = sortQualities(qualities).filter((quality) => quality.height !== null)
  if (videos.length === 0) {
    return sortQualities(qualities)[0]?.id ?? null
  }
  const upToFullHd = videos.filter((quality) => (quality.height ?? 0) <= 1080)
  return (upToFullHd[0] ?? videos[videos.length - 1])?.id ?? null
}

/**
 * DL-01 downloads the best picture up to 1080p, so its screen offers that one choice.
 * DL-05 will list every height the video offers, with the format.
 */
export function dl01Qualities(qualities: readonly DownloadQuality[]): DownloadQuality[] {
  const videos = qualities.filter((quality) => quality.height !== null)
  const bestId = recommendedQualityId(videos)
  const best = videos.find((quality) => quality.id === bestId)
  return best ? [best] : []
}
