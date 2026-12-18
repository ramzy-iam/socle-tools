import { useCallback } from 'react'
import { api, type Job } from '@/lib/api/api'
import type { MediaDownloadOptions } from '@/lib/bindings'
import { loadJobs } from '@/lib/api/bridge'
import { useJobsStore } from '@/lib/stores/jobs'
import { useDownloadSession } from './session'

/**
 * The download screen starts a job from a link instead of picked files, so it cannot use useToolJob.
 * The job id lives in the session, so the screen finds its download again after leaving it.
 */
export function useDownloadJob() {
  const jobId = useDownloadSession((state) => state.jobId)

  const job = useJobsStore(
    useCallback(
      (state: { jobs: Job[] }) => (jobId ? (state.jobs.find((entry) => entry.id === jobId) ?? null) : null),
      [jobId],
    ),
  )

  const start = useCallback(
    async (url: string, title: string, quality: string, outputFolder: string | null) => {
      const options = { quality } satisfies MediaDownloadOptions
      const started = await api.start_job({
        toolId: 'download-video',
        files: [url],
        options,
        outputFolder,
      })
      useJobsStore.getState().addJob({ ...started, title })
      useDownloadSession.getState().update({ jobId: started.id })
    },
    [],
  )

  const dismiss = useCallback(() => {
    useDownloadSession.getState().update({ jobId: null })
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
    running: job?.state === 'queued' || job?.state === 'running',
    start,
    cancel,
    dismiss,
  }
}
