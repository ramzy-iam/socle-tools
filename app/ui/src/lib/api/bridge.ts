import { useAssistantsStore } from '../stores/assistants'
import { useJobsStore } from '../stores/jobs'
import { api, type AppApi } from './api'

// Wires the engine's typed events into the stores. Sizes, outputs and the job's own
// fields are only in `list_jobs`, so a finished job is read back whole.
export function connectJobEvents(client: AppApi = api): () => void {
  const offProgress = client.subscribe('job-progress', (event) => {
    useJobsStore.getState().applyProgress(event.jobId, event.item, event.progress)
  })
  const offItemState = client.subscribe('job-item-state', (event) => {
    useJobsStore.getState().applyItemState(event.jobId, event.item, event.state, event.error)
  })
  const offDone = client.subscribe('job-done', (event) => {
    useJobsStore.getState().applyDone(event.jobId)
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

export function connectAssistantEvents(client: AppApi = api): () => void {
  return client.subscribe('mcp-request-confirmation', (request) => {
    useAssistantsStore.getState().receive(request)
  })
}

export async function loadJobs(client: AppApi = api): Promise<void> {
  useJobsStore.getState().mergeJobs(await client.list_jobs())
}
