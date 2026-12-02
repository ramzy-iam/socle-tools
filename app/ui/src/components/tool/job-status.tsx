import { CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import type { Job } from '@/lib/api/api'
import { findTool } from '@/lib/catalog'
import { errorArgs, errorMessageKey } from '@/lib/errors'
import { useFluent } from '@/lib/i18n/context'
import { Button } from '@/components/ui/button'
import { fileName } from './file-meta'

interface JobStatusProps {
  job: Job | null
  onCancel(): void
}

export function JobStatus({ job, onCancel }: JobStatusProps) {
  const translator = useFluent()
  const { t } = translator

  if (!job) {
    return null
  }

  const entry = findTool(job.toolId)
  const toolName = entry ? t(entry.tool.nameKey) : job.toolId

  if (job.state === 'queued' || job.state === 'running') {
    const progress = job.items.reduce((max, item) => Math.max(max, item.progress ?? 0), 0)
    const running = job.state === 'running'
    return (
      <div className="flex flex-col gap-2">
        <div
          role="progressbar"
          aria-label={t('queue-progress-label', { tool: toolName })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-valuetext={running ? t('job-progress', { progress }) : t('job-queued')}
          className="h-1.5 overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
            style={{ width: `${Math.max(progress, 4)}%` }}
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[13px] text-muted-foreground">
            {running ? t('job-progress', { progress }) : t('job-queued')}
          </span>
          <Button variant="outline" size="sm" className="ms-auto" onClick={onCancel}>
            {t('job-cancel')}
          </Button>
        </div>
      </div>
    )
  }

  if (job.state === 'done') {
    const saved = job.items.filter((item) => item.state === 'done').length
    return (
      <div className="flex items-start gap-3 rounded-lg bg-success/10 p-3 text-[13px] text-success-text">
        <CircleCheck className="mt-0.5 size-4 flex-none" aria-hidden />
        <b className="font-semibold">{t('job-done', { count: saved })}</b>
      </div>
    )
  }

  if (job.state === 'cancelled') {
    return (
      <div className="flex items-start gap-3 rounded-lg bg-muted p-3 text-[13px] text-muted-foreground">
        <CircleX className="mt-0.5 size-4 flex-none" aria-hidden />
        <span>{t('job-cancelled')}</span>
      </div>
    )
  }

  const failedItem = job.items.find((item) => item.error)
  const error = job.error ?? failedItem?.error ?? null

  return (
    <div className="flex items-start gap-3 rounded-lg bg-destructive/10 p-3 text-[13px] text-destructive-text">
      <CircleAlert className="mt-0.5 size-4 flex-none" aria-hidden />
      <div>
        <b className="block font-semibold">{t('job-failed-title')}</b>
        <span>
          {t(
            error ? errorMessageKey(error.code) : 'error-unknown',
            error ? errorArgs(error, failedItem ? fileName(failedItem.path) : undefined) : {},
          )}
        </span>
      </div>
    </div>
  )
}
