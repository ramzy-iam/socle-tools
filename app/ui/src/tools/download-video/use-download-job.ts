import { useCallback, useState } from 'react'
import { api, type Job } from '@/lib/api/api'
import type { MediaDownloadOptions } from '@/lib/bindings'
import { loadJobs } from '@/lib/api/bridge'
import { useJobsStore } from '@/lib/stores/jobs'

/**
 * The download screen starts a job from a link instead of picked files, so it cannot use useToolJob.
 * The job id lives here, so leaving the screen drops the download from view and the queue follows it.
 */
export function useDownloadJob() {
  const [jobId, setJobId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const job = useJobsStore(
    useCallback(
      (state: { jobs: Job[] }) => (jobId ? (state.jobs.find((entry) => entry.id === jobId) ?? null) : null),
      [jobId],
    ),
  )

  const start = useCallback(
    async (url: string, title: string, quality: string, outputFolder: string | null) => {
      const options = { quality } satisfies MediaDownloadOptions
      setSubmitting(true)
      try {
        const started = await api.start_job({
          toolId: 'download-video',
          files: [url],
          options,
          outputFolder,
        })
        useJobsStore.getState().addJob({ ...started, title })
        setJobId(started.id)
      } finally {
        setSubmitting(false)
      }
    },
    [],
  )

  const dismiss = useCallback(() => {
    setJobId(null)
  }, [])

  const cancel = useCallback(async () => {
    if (!jobId) {
      return
    }
    await api.cancel_job(jobId)
    await loadJobs()
  }, [jobId])

  return {
    job,
    submitting,
    start,
    cancel,
    dismiss,
  }
}
