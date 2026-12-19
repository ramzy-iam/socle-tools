import { useJobsStore } from '../stores/jobs'
import { useAppUpdateStore } from '../stores/app-update'
import { api, type AppApi } from './api'

// Wires the engine's typed events into the stores. Sizes, outputs and the job's own
// fields are only in `list_jobs`, so a finished job is read back whole.
export function connectJobEvents(client: AppApi = api): () => void {
  const offProgress = client.subscribe('job-progress', (event) => {
    useJobsStore
      .getState()
      .applyProgress(event.jobId, event.item, event.progress, event.speed, event.eta, event.finishing)
  })
  const offItemState = client.subscribe('job-item-state', (event) => {
    useJobsStore.getState().applyItemState(event.jobId, event.item, event.state, event.error, event.notice)
  })
  const offDone = client.subscribe('job-done', (event) => {
    useJobsStore.getState().applyDone(event.jobId, event.skipped)
    void loadJobs(client)
  })
  const offFailed = client.subscribe('job-failed', (event) => {
    useJobsStore.getState().applyFailed(event.jobId, event.error)
    void loadJobs(client)
  })

  return () => {
    offProgress()
    offItemState()
    offDone()
    offFailed()
  }
}

export async function loadJobs(client: AppApi = api): Promise<void> {
  useJobsStore.getState().mergeJobs(await client.list_jobs())
}

// Turns the scheduled check's result into the sidebar's quiet "Update available" line.
export function connectAppUpdateEvents(client: AppApi = api): () => void {
  return client.subscribe('app-update-available', (update) => {
    useAppUpdateStore.getState().announce(update)
  })
}
