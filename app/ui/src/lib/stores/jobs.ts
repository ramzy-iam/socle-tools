import { create } from 'zustand'
import type { EngineError, Job, JobItem, JobState } from '../api/api'

interface JobsState {
  jobs: Job[]
  setJobs(jobs: Job[]): void
  mergeJobs(jobs: Job[]): void
  addJob(job: Job): void
  applyProgress(
    jobId: string,
    item: number,
    progress: number | null,
    speed: number | null,
    eta: number | null,
    finishing: boolean,
  ): void
  applyItemState(
    jobId: string,
    item: number,
    state: JobState,
    error: EngineError | null,
    notice: EngineError | null,
  ): void
  applyDone(jobId: string, skipped: number): void
  applyFailed(jobId: string, error: EngineError | null): void
  cancelJob(jobId: string): void
  removeFinished(): void
}

function isActive(state: JobState): boolean {
  return state === 'queued' || state === 'running'
}

export const useJobsStore = create<JobsState>((set, get) => ({
  jobs: [],
  setJobs(jobs) {
    set({ jobs })
  },
  mergeJobs(jobs) {
    const current = get().jobs
    set({
      jobs: jobs.map((job) =>
        mergeJob(
          job,
          current.find((existing) => existing.id === job.id),
        ),
      ),
    })
  },
  addJob(job) {
    set({ jobs: [...get().jobs.filter((existing) => existing.id !== job.id), job] })
  },
  applyProgress(jobId, index, progress, speed, eta, finishing) {
    set({
      jobs: get().jobs.map((job) => {
        if (job.id !== jobId || !isActive(job.state)) {
          return job
        }
        return {
          ...job,
          state: 'running',
          items: job.items.map((item, itemIndex) =>
            itemIndex === index && isActive(item.state)
              ? { ...item, state: 'running', progress, speed, eta, finishing }
              : item,
          ),
        }
      }),
    })
  },
  applyItemState(jobId, index, state, error, notice) {
    set({
      jobs: get().jobs.map((job) => {
        if (job.id !== jobId) {
          return job
        }
        return {
          ...job,
          items: job.items.map((item, itemIndex) =>
            itemIndex === index
              ? {
                  ...item,
                  state,
                  progress:
                    state === 'done'
                      ? 100
                      : state === 'failed' || state === 'cancelled'
                        ? null
                        : item.progress,
                  speed: state === 'running' ? item.speed : null,
                  eta: state === 'running' ? item.eta : null,
                  finishing: state === 'running' && item.finishing,
                  notice,
                  error,
                }
              : item,
          ),
        }
      }),
    })
  },
  applyDone(jobId, skipped) {
    set({
      jobs: get().jobs.map((job) =>
        job.id === jobId
          ? {
              ...job,
              state: 'done',
              skipped,
              items: job.items.map((item) =>
                isActive(item.state)
                  ? { ...item, state: 'done', progress: 100, speed: null, eta: null, finishing: false }
                  : item,
              ),
            }
          : job,
      ),
    })
  },
  applyFailed(jobId, error) {
    set({
      jobs: get().jobs.map((job) =>
        job.id === jobId ? { ...job, state: 'failed', skipped: 0, error: error ?? firstItemError(job) } : job,
      ),
    })
  },
  cancelJob(jobId) {
    set({
      jobs: get().jobs.map((job) =>
        job.id === jobId
          ? {
              ...job,
              state: 'cancelled',
              skipped: 0,
              items: job.items.map((item) =>
                isActive(item.state)
                  ? { ...item, state: 'cancelled', progress: null, speed: null, eta: null, finishing: false }
                  : item,
              ),
            }
          : job,
      ),
    })
  },
  removeFinished() {
    set({
      jobs: get().jobs.filter((job) => isActive(job.state)),
    })
  },
}))

function firstItemError(job: Job): EngineError | null {
  return job.items.find((item) => item.error)?.error ?? null
}

// A refreshed job keeps the outputs and sizes it already learned when `list_jobs` does not
// carry them, and an error keeps the arguments it arrived with.
function mergeJob(loaded: Job, previous: Job | undefined): Job {
  if (!previous) {
    return loaded
  }
  return {
    ...loaded,
    items: loaded.items.map((item, index) => mergeItem(item, previous.items[index])),
    error: mergeError(loaded.error, previous.error),
    title: loaded.title ?? previous.title,
    format: loaded.format ?? previous.format,
  }
}

function mergeItem(loaded: JobItem, previous: JobItem | undefined): JobItem {
  if (!previous || previous.path !== loaded.path) {
    return loaded
  }
  return {
    ...loaded,
    output: loaded.output ?? previous.output,
    outputs: loaded.outputs.length > 0 ? loaded.outputs : previous.outputs,
    keptOriginal: loaded.output === null ? previous.keptOriginal : loaded.keptOriginal,
    largerThanOriginal: loaded.output === null ? previous.largerThanOriginal : loaded.largerThanOriginal,
    inputSize: loaded.inputSize ?? previous.inputSize,
    outputSize: loaded.outputSize ?? previous.outputSize,
    notice: loaded.notice ?? previous.notice,
    error: mergeError(loaded.error, previous.error),
  }
}

function mergeError(loaded: EngineError | null, previous: EngineError | null): EngineError | null {
  if (!loaded) {
    return previous
  }
  if (!previous || previous.code !== loaded.code) {
    return loaded
  }
  return { code: loaded.code, args: { ...previous.args, ...loaded.args } }
}

export function activeJobCount(jobs: readonly Job[]): number {
  return jobs.filter((job) => isActive(job.state)).length
}
