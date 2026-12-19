import { FolderOpen } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/api'
import { useFluent } from '@/lib/i18n/context'
import { useSettingsStore } from '@/lib/stores/settings'
import { cn } from '@/lib/cn'

export function ToolLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">{children}</div>
  )
}

interface PanelProps {
  title?: ReactNode
  badge?: number
  className?: string
  children: ReactNode
}

export function Panel({ title, badge, className, children }: PanelProps) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-surface p-5 shadow-sm',
        className,
      )}
    >
      {title ? (
        <h2 className="flex items-center gap-2 text-base font-semibold">
          {title}
          {badge ? (
            <span className="ms-auto inline-flex h-[22px] items-center rounded-full bg-secondary px-2 text-sm font-semibold">
              {badge}
            </span>
          ) : null}
        </h2>
      ) : null}
      {children}
    </section>
  )
}

interface OutputRowProps {
  /** The folder chosen on this tool screen; null means the Settings folder or next to the originals. */
  outputFolder: string | null
  onChoose: (folder: string) => void
  /** What the row says with no folder chosen; a download has no originals to sit next to. */
  emptyLabel?: string
}

export function OutputRow({ outputFolder, onChoose, emptyLabel }: OutputRowProps) {
  const { t } = useFluent()
  const settingsFolder = useSettingsStore((state) => state.settings.outputFolder)
  const [picking, setPicking] = useState(false)
  const [failed, setFailed] = useState(false)
  const destinationId = useId()
  const folder = outputFolder ?? settingsFolder

  async function chooseFolder(): Promise<void> {
    if (picking) {
      return
    }
    setPicking(true)
    setFailed(false)
    try {
      const picked = await api.pick_folder()
      if (picked) {
        onChoose(picked)
      }
    } catch {
      setFailed(true)
    } finally {
      setPicking(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <FolderOpen className="size-4 flex-none" aria-hidden />
        <span id={destinationId} className="min-w-0 truncate" title={folder ?? undefined}>
          {folder ? t('output-folder-in', { folder }) : (emptyLabel ?? t('output-folder'))}
        </span>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          disabled={picking}
          aria-describedby={destinationId}
          onClick={() => void chooseFolder()}
        >
          {picking ? t('output-folder-choosing') : t('output-folder-change')}
        </Button>
      </div>
      {failed ? (
        <p role="alert" className="text-sm text-destructive-text">
          {t('output-folder-error')}
        </p>
      ) : null}
    </>
  )
}
