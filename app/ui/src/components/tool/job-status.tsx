import { CircleAlert, CircleCheck, CircleX, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Job } from '@/lib/api/api'
import { findTool } from '@/lib/catalog'
import { downloadDetail } from '@/lib/download-progress'
import { errorArgs, errorMessageKey } from '@/lib/errors'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { fileName } from './file-meta'

interface JobStatusProps {
  job: Job | null
  onCancel(): void
  /** Hides the message of a finished job from this screen; the job stays in the queue. */
  onDismiss(): void
}

export function JobStatus({ job, onCancel, onDismiss }: JobStatusProps) {
  const translator = useFluent()
  const { t } = translator

  if (!job) {
    return null
  }

  const entry = findTool(job.toolId)
  const toolName = entry ? t(entry.tool.nameKey) : job.toolId

  if (job.state === 'queued' || job.state === 'running') {
    const first = job.items[0]
    const progress = job.items.reduce((max, item) => Math.max(max, item.progress ?? 0), 0)
    const running = job.state === 'running'
    const finishing = running && first?.finishing === true
    const detail = first ? downloadDetail(first, translator) : null
    const status = activeStatus(running, finishing, progress, t)
    return (
      <div className="flex flex-col gap-2">
        <div
          role="progressbar"
          aria-label={t('queue-progress-label', { tool: toolName })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={running && !finishing ? progress : undefined}
          aria-valuetext={status}
          className="h-1.5 overflow-hidden rounded-full bg-secondary"
        >
          {running && finishing ? (
            <div className="queue-progress-indeterminate h-full w-1/3 rounded-full bg-primary" />
          ) : null}
          {running && !finishing ? (
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${Math.max(progress, 4)}%` }}
            />
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground tabular-nums">{status}</span>
          <Button variant="outline" size="sm" className="ms-auto" onClick={onCancel}>
            {t('job-cancel')}
          </Button>
        </div>
        {detail ? <span className="text-xs text-muted-foreground tabular-nums">{detail}</span> : null}
      </div>
    )
  }

  if (job.state === 'done') {
    const saved = job.items.filter((item) => item.state === 'done').length
    return (
      <Finished icon={CircleCheck} className="bg-success/10 text-success-text" onDismiss={onDismiss}>
        <b className="font-semibold">{t('job-done', { count: saved })}</b>
      </Finished>
    )
  }

  if (job.state === 'cancelled') {
    return (
      <Finished icon={CircleX} className="bg-muted text-muted-foreground" onDismiss={onDismiss}>
        <span>{t('job-cancelled')}</span>
      </Finished>
    )
  }

  const failedItem = job.items.find((item) => item.error)
  const error = job.error ?? failedItem?.error ?? null

  return (
    <Finished icon={CircleAlert} className="bg-destructive/10 text-destructive-text" onDismiss={onDismiss}>
      <div>
        <b className="block font-semibold">{t('job-failed-title')}</b>
        <span>
          {t(
            error ? errorMessageKey(error.code) : 'error-unknown',
            error ? errorArgs(error, failedItem ? fileName(failedItem.path) : undefined) : {},
          )}
        </span>
      </div>
    </Finished>
  )
}

/** What a queued or running job says next to its bar. */
function activeStatus(running: boolean, finishing: boolean, progress: number, t: Translator['t']): string {
  if (!running) {
    return t('job-queued')
  }
  if (finishing) {
    return t('download-finishing')
  }
  return t('job-progress', { progress })
}

interface FinishedProps {
  icon: LucideIcon
  className: string
  onDismiss(): void
  children: ReactNode
}

/** The message of a finished job, with a button that closes it. */
function Finished({ icon: Icon, className, onDismiss, children }: FinishedProps) {
  const { t } = useFluent()
  return (
    <div className={cn('flex items-start gap-3 rounded-lg p-3 text-sm', className)}>
      <Icon className="mt-0.5 size-4 flex-none" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('job-status-dismiss')}
        onClick={onDismiss}
        className="-my-1 -me-1 text-current"
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  )
}
