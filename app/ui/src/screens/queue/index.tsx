import { Link } from '@tanstack/react-router'
import { List } from 'lucide-react'
import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api, type EngineError, type Job } from '@/lib/api/api'
import { loadJobs } from '@/lib/api/bridge'
import { useFluent } from '@/lib/i18n/context'
import { useJobsStore } from '@/lib/stores/jobs'
import { JobRow } from './job-row'

const IN_PROGRESS_ID = 'queue-in-progress'
const FINISHED_ID = 'queue-finished'

export function QueueScreen() {
  const { t } = useFluent()
  const jobs = useJobsStore((state) => state.jobs)
  const cancelJob = useJobsStore((state) => state.cancelJob)
  const addJob = useJobsStore((state) => state.addJob)
  const removeFinished = useJobsStore((state) => state.removeFinished)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, EngineError>>({})
  const active = sortByCreated(jobs.filter(isActive))
  const finished = sortFinished(jobs.filter((job) => !isActive(job)))
  const canClear = finished.length > 0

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

  async function handleRemove(job: Job): Promise<void> {
    setBusyId(job.id)
    try {
      await api.remove_job(job.id)
      // No event is sent: read the queue back so the removed job disappears.
      await loadJobs()
    } catch (rejection) {
      setRowErrors((current) => ({ ...current, [job.id]: rejectedError(rejection) }))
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
      addJob({
        ...retried,
        title: job.title ?? retried.title,
        format: job.format ?? retried.format,
      })
      clearRowError(job.id)
    } catch (rejection) {
      setRowErrors((current) => ({ ...current, [job.id]: rejectedError(rejection) }))
    } finally {
      setBusyId(null)
    }
  }

  async function handleReveal(job: Job, path: string): Promise<void> {
    try {
      await api.reveal_in_folder(path)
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

  function rows(list: readonly Job[]) {
    return list.map((job) => (
      <JobRow
        key={job.id}
        job={job}
        busy={busyId === job.id}
        rowError={rowErrors[job.id] ?? null}
        onCancel={(entry) => void handleCancel(entry)}
        onRetry={(entry) => void handleRetry(entry)}
        onReveal={(entry, path) => void handleReveal(entry, path)}
        onRemove={(entry) => void handleRemove(entry)}
      />
    ))
  }

  return (
    <Page titleKey="queue-title" back={false}>
      {jobs.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-surface px-5 py-14 text-center text-muted-foreground ring-1 ring-border">
          <div className="flex size-[52px] items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
            <List className="size-6" aria-hidden />
          </div>
          <b className="text-base text-foreground">{t('queue-empty-title')}</b>
          <span className="max-w-[42ch]">{t('queue-empty-description')}</span>
          <Button asChild variant="outline" className="mt-1">
            <Link to="/tools">{t('home-browse-all')}</Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {active.length > 0 ? (
            <section aria-labelledby={IN_PROGRESS_ID} className="flex flex-col gap-3">
              <div className="flex min-h-8 items-center gap-2">
                <h2 id={IN_PROGRESS_ID} className="text-base font-semibold">
                  {t('queue-section-progress')}
                </h2>
              </div>
              <ul className={JOB_LIST}>{rows(active)}</ul>
            </section>
          ) : null}

          {finished.length > 0 ? (
            <section aria-labelledby={FINISHED_ID} className="flex flex-col gap-3">
              <div className="flex min-h-8 items-center gap-2">
                <h2 id={FINISHED_ID} className="text-base font-semibold">
                  {t('queue-section-finished')}
                </h2>
                {canClear ? (
                  <Button variant="ghost" size="sm" className="ms-auto" onClick={() => void handleClear()}>
                    {t('queue-clear-finished')}
                  </Button>
                ) : null}
              </div>
              <ul className={JOB_LIST}>{rows(finished)}</ul>
            </section>
          ) : null}
        </div>
      )}
    </Page>
  )
}

// Every row shares these columns (subgrid): the inset, the tile, the title, the state, the actions and
// the end inset. State and actions take the width of their content, so longer languages never overlap.
const JOB_LIST =
  'grid grid-cols-[4px_36px_minmax(0,1fr)_auto_auto_0px] gap-x-4 overflow-hidden rounded-xl bg-surface ring-1 ring-border'

// Rust rejects with a bare error code; the row translates it with Fluent.
function rejectedError(rejection: unknown): EngineError {
  return { code: typeof rejection === 'string' ? rejection : 'job-failed', args: {} }
}

function isActive(job: Job): boolean {
  return job.state === 'queued' || job.state === 'running'
}

function sortByCreated(jobs: readonly Job[]): Job[] {
  return [...jobs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

// Failed jobs first, then jobs done with skipped files, then plain done ones;
// cancelled jobs come last.
function sortFinished(jobs: readonly Job[]): Job[] {
  return [...jobs].sort((a, b) => finishedRank(a) - finishedRank(b) || a.createdAt.localeCompare(b.createdAt))
}

function finishedRank(job: Job): number {
  if (job.state === 'failed') {
    return 0
  }
  if (job.state === 'done' && job.skipped > 0) {
    return 1
  }
  if (job.state === 'done') {
    return 2
  }
  return 3
}
