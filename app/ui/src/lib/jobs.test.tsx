import { waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { connectJobEvents } from './api/bridge'
import { createMockApi } from './api/mock'
import { useJobsStore } from './stores/jobs'

describe('criterion 5: a mock job feeds the store with progress, done and failed events', () => {
  it('receives progress, done and failed events the way Tauri events will arrive', async () => {
    useJobsStore.getState().setJobs([])
    const client = createMockApi({ stepMs: 1, steps: 3 })
    const progresses: (number | null)[] = []
    client.subscribe('job-progress', (event) => {
      progresses.push(event.progress)
    })
    const disconnect = connectJobEvents(client)

    const job = await client.start_job({ toolId: 'compress-pdf', files: ['report.pdf'] })
    useJobsStore.getState().addJob(job)

    await waitFor(() => {
      expect(useJobsStore.getState().jobs[0]?.state).toBe('done')
    })
    expect(useJobsStore.getState().jobs[0]?.items[0]?.output).toBe('report-result.pdf')
    expect(progresses.length).toBeGreaterThan(0)

    const failing = await client.start_job({ toolId: 'compress-pdf', files: ['damaged.pdf'] })
    useJobsStore.getState().addJob(failing)

    await waitFor(() => {
      const failed = useJobsStore.getState().jobs.find((entry) => entry.id === failing.id)
      expect(failed?.state).toBe('failed')
      expect(failed?.error?.code).toBe('file-damaged')
    })

    disconnect()
  })

  it('cancels a running mock job', async () => {
    const client = createMockApi({ stepMs: 50, steps: 5 })
    const job = await client.start_job({ toolId: 'convert-images', files: ['photo.jpg'] })

    await client.cancel_job(job.id)

    const [cancelled] = await client.list_jobs()
    expect(cancelled?.state).toBe('cancelled')
  })

  it('keeps the failed items failed and reads the sizes once a batch ends', async () => {
    useJobsStore.getState().setJobs([])
    const client = createMockApi({ stepMs: 1, steps: 3 })
    const disconnect = connectJobEvents(client)

    const batch = await client.start_job({
      toolId: 'compress-pdf',
      files: ['one.pdf', 'damaged.pdf', 'two.pdf'],
    })
    useJobsStore.getState().addJob(batch)

    await waitFor(() => {
      const [job] = useJobsStore.getState().jobs
      expect(job?.state).toBe('done')
      expect(job?.items.map((item) => item.path)).toEqual(['one.pdf', 'damaged.pdf', 'two.pdf'])
      expect(job?.items.filter((item) => item.state === 'failed').map((item) => item.path)).toEqual([
        'damaged.pdf',
      ])
      expect(job?.items[0]?.inputSize).toBeGreaterThan(0)
      expect(job?.items[0]?.outputSize).toBeLessThan(job?.items[0]?.inputSize ?? 0)
    })

    disconnect()
  })
})
