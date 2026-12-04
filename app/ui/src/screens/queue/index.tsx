import { Link } from '@tanstack/react-router'
import { List } from 'lucide-react'
import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api, type EngineError, type Job } from '@/lib/api/api'
import { useFluent } from '@/lib/i18n/context'
import { useJobsStore } from '@/lib/stores/jobs'
import { JobRow } from './job-row'

export function QueueScreen() {
  const { t } = useFluent()
  const jobs = useJobsStore((state) => state.jobs)
  const cancelJob = useJobsStore((state) => state.cancelJob)
  const addJob = useJobsStore((state) => state.addJob)
  const removeFinished = useJobsStore((state) => state.removeFinished)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, EngineError>>({})
  const canClear = jobs.some((job) => !isActive(job))

  async function handleCancel(job: Job): Promise<void> {
    setBusyId(job.id)
    try {
      await api.cancel_job(job.id)
      cancelJob(job.id)
    } catch {
      // A cancel that fails leaves the job as it is; the next progress event tells the truth.
    } finally {
      setBusyId(null)
    }
  }

  async function handleRetry(job: Job): Promise<void> {
    const paths = job.items.filter((item) => item.state === 'failed').map((item) => item.path)
    if (paths.length === 0) {
      return
    }
    setBusyId(job.id)
    try {
      const retried = await api.retry_items(job.id, paths)
      addJob(job.title ? { ...retried, title: job.title } : retried)
      clearRowError(job.id)
    } catch (rejection) {
      setRowErrors((current) => ({ ...current, [job.id]: rejectedError(rejection) }))
    } finally {
      setBusyId(null)
    }
  }

  async function handleReveal(job: Job): Promise<void> {
    const output = job.items.find((item) => item.output !== null)?.output
    if (!output) {
      return
    }
    try {
      await api.reveal_in_folder(output)
      clearRowError(job.id)
    } catch (rejection) {
      setRowErrors((current) => ({ ...current, [job.id]: rejectedError(rejection) }))
    }
  }

  function clearRowError(jobId: string): void {
    setRowErrors((current) => {
      if (!(jobId in current)) {
        return current
      }
      const next = { ...current }
      delete next[jobId]
      return next
    })
  }

  async function handleClear(): Promise<void> {
    try {
      await api.clear_finished()
      removeFinished()
    } catch {
      // The list stays as it is.
    }
  }

  return (
    <Page
      titleKey="queue-title"
      descriptionKey="queue-description"
      back={false}
      actions={
        canClear ? (
          <Button variant="ghost" size="sm" onClick={() => void handleClear()}>
            {t('queue-clear-finished')}
          </Button>
        ) : undefined
      }
    >
      {jobs.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-surface px-5 py-14 text-center text-muted-foreground ring-1 ring-border">
          <div className="flex size-[52px] items-center justify-center rounded-[14px] bg-primary-soft text-primary-soft-foreground">
            <List className="size-6" aria-hidden />
          </div>
          <b className="text-base text-foreground">{t('queue-empty-title')}</b>
          <span className="max-w-[42ch]">{t('queue-empty-description')}</span>
          <Button asChild variant="outline" className="mt-1">
            <Link to="/">{t('queue-empty-action')}</Link>
          </Button>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-2xl bg-surface ring-1 ring-border">
          {sortJobs(jobs).map((job) => (
            <JobRow
              key={job.id}
              job={job}
              busy={busyId === job.id}
              rowError={rowErrors[job.id] ?? null}
              onCancel={(entry) => void handleCancel(entry)}
              onRetry={(entry) => void handleRetry(entry)}
              onReveal={(entry) => void handleReveal(entry)}
            />
          ))}
        </ul>
      )}
    </Page>
  )
}

// Rust rejects with a bare error code; the row translates it with Fluent.
function rejectedError(rejection: unknown): EngineError {
  return { code: typeof rejection === 'string' ? rejection : 'job-failed', args: {} }
}

function isActive(job: Job): boolean {
  return job.state === 'queued' || job.state === 'running'
}

function sortJobs(jobs: readonly Job[]): Job[] {
  return [...jobs].sort((a, b) => {
    const activeA = isActive(a)
    const activeB = isActive(b)
    if (activeA !== activeB) {
      return activeA ? -1 : 1
    }
    return a.createdAt.localeCompare(b.createdAt)
  })
}
