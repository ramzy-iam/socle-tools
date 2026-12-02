import type { Job } from '@/lib/api/api'

export function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] ?? path
}

// The engine reports progress but not a time; the queue estimates the rest from
// how long the job has run. Progress 0 or unknown gives no estimate.
export function remainingMinutes(job: Job, now: number = Date.now()): number | null {
  const progress = job.items.find((item) => item.progress !== null)?.progress ?? null
  if (progress === null || progress <= 0 || progress >= 100) {
    return null
  }
  const elapsed = now - Date.parse(job.createdAt)
  if (!Number.isFinite(elapsed) || elapsed <= 0) {
    return null
  }
  return Math.max(1, Math.ceil((elapsed * (100 - progress)) / progress / 60_000))
}
