import type { ClassifiedFile, FileKind } from '@/lib/api/api'
import { formatBytes } from '@/lib/format-bytes'
import type { Translator } from '@/lib/i18n/messages'

export interface ToolFile {
  path: string
  kind: FileKind
  /** The format the engine detected, such as 'jpeg' or 'heic'. */
  format: string | null
  pages: number | null
  width: number | null
  height: number | null
  bytes: number | null
}

export function toToolFile(file: ClassifiedFile): ToolFile {
  return {
    path: file.path,
    kind: file.kind,
    format: file.format,
    pages: file.pages ?? null,
    width: file.width ?? null,
    height: file.height ?? null,
    bytes: file.bytes ?? null,
  }
}

export function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] ?? path
}

export function fileMeta(file: ToolFile, translator: Translator): string {
  const parts: string[] = []
  if (file.pages !== null) {
    parts.push(translator.t('file-pages', { count: file.pages }))
  }
  if (file.width !== null && file.height !== null) {
    parts.push(
      translator.t('file-dimensions', {
        width: translator.number(file.width, { useGrouping: false }),
        height: translator.number(file.height, { useGrouping: false }),
      }),
    )
  }
  if (file.bytes !== null) {
    parts.push(formatBytes(file.bytes, translator))
  }
  return parts.join(' · ')
}
