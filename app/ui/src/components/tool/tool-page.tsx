import { FolderOpen } from 'lucide-react'
import type { ReactNode } from 'react'
import { useFluent } from '@/lib/i18n/context'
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
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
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

export function OutputRow() {
  const { t } = useFluent()

  return (
    <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
      <FolderOpen className="size-4 flex-none" aria-hidden />
      <span className="min-w-0">{t('output-folder')}</span>
    </div>
  )
}
