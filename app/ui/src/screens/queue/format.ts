import type { Job } from '@/lib/api/api'
import { formatName } from '@/lib/format-name'
import type { Translator } from '@/lib/i18n/messages'

export { fileName } from '@/lib/file-drop'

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

// Tools whose name reads as an action, so the chosen format completes the sentence
// ("Convert images to JPG"). The other tools keep their plain name.
const FORMAT_IN_TITLE: ReadonlySet<string> = new Set(['convert-images', 'convert-video'])

export function rowTitle(job: Job, toolName: string, t: Translator['t']): string {
  if (job.format && FORMAT_IN_TITLE.has(job.toolId)) {
    return t('queue-tool-format', { tool: toolName, format: formatName(job.format, t) })
  }
  return toolName
}

export interface OutputFolder {
  path: string
  count: number
  /** A file in the folder, which reveal_in_folder opens the folder from. */
  firstOutput: string
}

/** The folders this job wrote to, in the order its outputs were written. */
export function outputFolders(job: Job): OutputFolder[] {
  const folders = new Map<string, OutputFolder>()
  for (const item of job.items) {
    for (const output of item.outputs) {
      const path = folderOf(output.path)
      const folder = folders.get(path)
      folders.set(
        path,
        folder ? { ...folder, count: folder.count + 1 } : { path, count: 1, firstOutput: output.path },
      )
    }
  }
  return [...folders.values()]
}

function folderOf(path: string): string {
  const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (separator < 0) {
    return ''
  }
  const folder = path.slice(0, separator)
  if (folder !== '') {
    // Keep the separator on a Windows drive root ("C:\").
    return folder.length === 2 && folder.endsWith(':') ? `${folder}${path[separator]}` : folder
  }
  return path.slice(0, 1)
}

/** Cuts a long name in the middle and keeps its extension; the row shows the full name on hover. */
export function middleName(name: string, max = 36): string {
  if (name.length <= max) {
    return name
  }
  const dot = name.lastIndexOf('.')
  const extension = dot > 0 ? name.slice(dot) : ''
  const base = dot > 0 ? name.slice(0, dot) : name
  const kept = max - extension.length - 1
  if (kept < 2 || base.length <= kept) {
    return name
  }
  const head = Math.ceil(kept * 0.7)
  return `${base.slice(0, head)}…${base.slice(base.length - (kept - head))}${extension}`
}
