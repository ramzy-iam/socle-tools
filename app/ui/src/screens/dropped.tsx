import { useNavigate } from '@tanstack/react-router'
import { Upload, X } from 'lucide-react'
import { ToolCard } from '@/components/tool-card'
import { Button } from '@/components/ui/button'
import type { ClassifiedFile, FileKind } from '@/lib/api/api'
import { TOOLS, toolAccepts } from '@/lib/catalog'
import { errorMessageKey } from '@/lib/errors'
import { fileName } from '@/lib/file-drop'
import { formatName } from '@/lib/format-name'
import { useFluent } from '@/lib/i18n/context'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'

const KIND_ORDER: readonly FileKind[] = ['pdf', 'image', 'video', 'audio']

/** The detected formats of a group, once each, in the order the files appear. */
function formatsOf(files: ClassifiedFile[]): string[] {
  const formats: string[] = []
  for (const file of files) {
    if (file.format !== null && !formats.includes(file.format)) {
      formats.push(file.format)
    }
  }
  return formats
}

export function DroppedScreen() {
  const { t } = useFluent()
  const navigate = useNavigate()
  const files = useDroppedFilesStore((state) => state.files)
  const error = useDroppedFilesStore((state) => state.error)
  const assignToTool = useDroppedFilesStore((state) => state.assignToTool)
  const clear = useDroppedFilesStore((state) => state.clear)

  const groups = KIND_ORDER.map((kind) => {
    const kindFiles = files.filter((file) => file.kind === kind)
    return { kind, files: kindFiles, formats: formatsOf(kindFiles) }
  }).filter((group) => group.files.length > 0)
  const unreadable = files.filter((file) => file.error !== null)
  const unsupported = files.filter((file) => file.kind === 'other' && file.error === null)
  const summary = groups
    .map((group) => {
      const label = t(`dropped-kind-${group.kind}`, { count: group.files.length })
      if (group.formats.length === 0) {
        return label
      }
      return t('dropped-summary-formats', {
        summary: label,
        formats: group.formats.map((format) => formatName(format, t)).join(', '),
      })
    })
    .join(' · ')

  function cancel(): void {
    clear()
    void navigate({ to: '/' })
  }

  return (
    <div className="flex max-w-[980px] flex-col gap-[22px] px-9 pt-7 pb-10">
      <header className="flex items-center gap-3.5">
        <h1 className="text-xl font-bold tracking-tight">{t('dropped-title')}</h1>
        <span className="flex-1" />
        <Button variant="ghost" onClick={cancel}>
          <X className="size-4" aria-hidden />
          {t('dropped-cancel')}
        </Button>
      </header>

      {files.length > 0 ? (
        <div
          data-testid="dropped-ready"
          className="flex items-center gap-[18px] rounded-2xl border-[1.5px] border-border-strong bg-surface px-7 py-[26px]"
        >
          <span className="flex size-[46px] shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
            <Upload className="size-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <b className="block text-base font-semibold">
              {t('dropped-files-ready', { count: files.length })}
            </b>
            <span className="text-muted-foreground">{summary}</span>
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-1 rounded-2xl border-[1.5px] border-dashed border-border-strong bg-surface px-7 py-[26px]">
          <b className="text-base font-semibold">{t('dropped-empty')}</b>
          <span className="text-muted-foreground">{t('dropped-supported')}</span>
        </div>
      )}

      {unsupported.length > 0 ? (
        <p role="status" className="rounded-lg bg-warning/10 px-4 py-3 text-sm text-warning-text">
          {t('dropped-unsupported', {
            names: unsupported.map((file) => fileName(file.path)).join(', '),
          })}
        </p>
      ) : null}

      {unreadable.length > 0 ? (
        <p role="status" className="rounded-lg bg-warning/10 px-4 py-3 text-sm text-warning-text">
          {t('dropped-unreadable', {
            names: unreadable.map((file) => fileName(file.path)).join(', '),
          })}
        </p>
      ) : null}

      {error !== null ? (
        <p role="status" className="rounded-lg bg-warning/10 px-4 py-3 text-sm text-warning-text">
          {t(errorMessageKey(error))}
        </p>
      ) : null}

      {groups.map((group) => {
        const kindLabel = t(`dropped-kind-${group.kind}`, { count: group.files.length })
        const tools = TOOLS.filter((entry) => toolAccepts(entry.tool, group.kind))
        return (
          <section key={group.kind} className="flex flex-col gap-2.5">
            <h2 className="text-sm font-semibold text-muted-foreground">
              {t('dropped-for-kind', { count: group.files.length, kind: kindLabel })}
            </h2>
            <div className="flex max-w-[640px] flex-col overflow-hidden rounded-lg bg-surface shadow-[0_0_0_1px_var(--border)]">
              {tools.map((entry) => (
                <ToolCard
                  key={entry.tool.id}
                  category={entry.category}
                  tool={entry.tool}
                  variant="row"
                  onSelect={() => assignToTool(entry.tool.id)}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
