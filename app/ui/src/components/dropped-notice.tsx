import { CircleCheck, CircleExclamationPoint, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { findTool, toolAccepts } from '@/lib/catalog'
import { fileName } from '@/lib/file-drop'
import { useFluent } from '@/lib/i18n/context'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'

// Shown on a tool screen after files were dropped on it, or after one was chosen
// on the "Files dropped" screen (START-04).
export function DroppedNotice({ toolId }: { toolId: string | null }) {
  const { t } = useFluent()
  const files = useDroppedFilesStore((state) => state.files)
  const assignedToolId = useDroppedFilesStore((state) => state.toolId)
  const clear = useDroppedFilesStore((state) => state.clear)

  const entry = toolId ? findTool(toolId) : undefined
  if (!toolId || assignedToolId !== toolId || !entry || files.length === 0) {
    return null
  }

  const accepted = files.filter((file) => toolAccepts(entry.tool, file.kind))
  const skipped = files.filter((file) => !toolAccepts(entry.tool, file.kind))
  const toolName = t(entry.tool.nameKey)
  const names = skipped.map((file) => fileName(file.path)).join(', ')
  const Icon = accepted.length > 0 ? CircleCheck : CircleExclamationPoint

  return (
    <div
      role="status"
      className="fixed end-6 bottom-6 z-40 flex w-[360px] items-start gap-3 rounded-[14px] border border-border bg-popover p-3.5 shadow-[var(--shadow-lg)]"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <b className="block font-semibold">
          {accepted.length > 0
            ? t('dropped-notice-added', { count: accepted.length, tool: toolName })
            : t('dropped-notice-none', { tool: toolName })}
        </b>
        {skipped.length > 0 ? (
          <span className="mt-0.5 block text-[13px] break-words text-muted-foreground">
            {t('dropped-notice-skipped', { count: skipped.length, names })}
          </span>
        ) : null}
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('dropped-notice-dismiss')}
        onClick={clear}
        className="-me-1 -mt-1 text-muted-foreground"
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  )
}
