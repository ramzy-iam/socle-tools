import { useEffect, useRef, useState } from 'react'
import type { Job } from '@/lib/api/api'
import { findTool } from '@/lib/catalog'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { useJobsStore } from '@/lib/stores/jobs'

interface Tracked {
  state: Job['state']
  step: number
}

// The single polite live region for job progress (START-06): a screen reader hears
// a step at most once every ten percent, then the completion or the failure.
export function JobAnnouncer() {
  const translator = useFluent()
  const tracked = useRef(new Map<string, Tracked>())
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    const { t } = translator

    function track(jobs: readonly Job[]): string[] {
      const messages: string[] = []
      for (const job of jobs) {
        const step = progressStep(job)
        const before = tracked.current.get(job.id)
        tracked.current.set(job.id, { state: job.state, step })
        if (!before) {
          continue
        }
        if (job.state === before.state) {
          if (isActive(job) && step > before.step) {
            messages.push(announceProgress(job, Math.min(step * 10, 100), translator))
          }
          continue
        }
        if (job.state === 'done') {
          messages.push(announceDone(job, translator))
        } else if (job.state === 'failed') {
          messages.push(t('job-announce-failed', { tool: toolName(job, translator) }))
        }
      }
      return messages
    }

    track(useJobsStore.getState().jobs)
    return useJobsStore.subscribe((state) => {
      const messages = track(state.jobs)
      if (messages.length > 0) {
        setAnnouncement(messages.join(' '))
      }
    })
  }, [translator])

  return (
    <div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="job-announcer">
      {announcement}
    </div>
  )
}

function isActive(job: Job): boolean {
  return job.state === 'queued' || job.state === 'running'
}

function progressStep(job: Job): number {
  const maximum = job.items.reduce((max, item) => Math.max(max, item.progress ?? 0), 0)
  return Math.floor(maximum / 10)
}

function toolName(job: Job, translator: Translator): string {
  const entry = findTool(job.toolId)
  return entry ? translator.t(entry.tool.nameKey) : job.toolId
}

function announceProgress(job: Job, progress: number, translator: Translator): string {
  return translator.t('job-announce-progress', {
    tool: toolName(job, translator),
    progress,
  })
}

function announceDone(job: Job, translator: Translator): string {
  const saved = job.items.filter((item) => item.state === 'done').length
  return translator.t('job-announce-done', { tool: toolName(job, translator), count: saved })
}
