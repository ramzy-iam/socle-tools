import { fireEvent } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'
import type { FileDragEvent, Job, JsRuntimeProgressEvent } from './api'
import { createMockApi } from './mock'

describe('START-04: in a browser the mock turns DOM file drags into file-drag events', () => {
  it('in a browser, a DOM file drop becomes a file-drag event with the file names', () => {
    const client = createMockApi()
    const received: FileDragEvent[] = []
    const off = client.subscribe('file-drag', (event) => received.push(event))

    fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'], files: [] } })
    fireEvent.drop(window, {
      dataTransfer: {
        types: ['Files'],
        files: [new File(['x'], 'scan.pdf'), new File(['y'], 'photo.png')],
      },
    })

    expect(received).toEqual([{ type: 'enter' }, { type: 'drop', paths: ['scan.pdf', 'photo.png'] }])
    off()
  })

  it('ignores a drag without files, such as reordering rows', () => {
    const client = createMockApi()
    const received: FileDragEvent[] = []
    const off = client.subscribe('file-drag', (event) => received.push(event))

    fireEvent.dragEnter(window, { dataTransfer: { types: ['text/plain'], files: [] } })
    fireEvent.drop(window, { dataTransfer: { types: ['text/plain'], files: [] } })

    expect(received).toEqual([])
    off()
  })
})

describe('DL-03: the mock shows the extra component some sites need', () => {
  const LINK = 'https://www.youtube.com/watch?v=8hP9D6kZseM'

  async function needsRuntime(client: ReturnType<typeof createMockApi>): Promise<boolean> {
    const analysis = await client.analyze_link(LINK)
    if (!analysis.ok) {
      throw new Error('the mock should analyse a YouTube link')
    }
    return analysis.info.needsJsRuntime
  }

  it('reports the need, streams progress, installs, then analyses without the need', async () => {
    const client = createMockApi()
    client.simulateJsRuntime({ needed: true, steps: 2, stepMs: 0 })
    const progress: JsRuntimeProgressEvent[] = []
    const off = client.subscribe('js-runtime-progress', (event) => progress.push(event))

    expect(await needsRuntime(client)).toBe(true)
    const before = await client.get_js_runtime()
    expect(before.installedVersion).toBeNull()

    const installed = await client.install_js_runtime()

    expect(installed.installedVersion).not.toBeNull()
    expect(progress).toEqual([
      { receivedBytes: 21_450_000, totalBytes: 42_900_000 },
      { receivedBytes: 42_900_000, totalBytes: 42_900_000 },
    ])
    expect(await needsRuntime(client)).toBe(false)
    off()
  })

  it('fails with the code a test sets, and can be cancelled', async () => {
    const failing = createMockApi()
    failing.simulateJsRuntime({ needed: true, failure: 'component-damaged' })
    await expect(failing.install_js_runtime()).rejects.toBe('component-damaged')

    const cancelling = createMockApi()
    cancelling.simulateJsRuntime({ needed: true, steps: 2, stepMs: 0 })
    const installing = cancelling.install_js_runtime()
    await cancelling.cancel_js_runtime_install()
    await expect(installing).rejects.toBe('cancelled')
  })
})

describe('JOB-12: remove a finished job from the mock queue', () => {
  async function runToDone(
    client: ReturnType<typeof createMockApi>,
    toolId: string,
    path: string,
  ): Promise<Job> {
    const done = new Promise<void>((resolve) => {
      const off = client.subscribe('job-done', () => {
        off()
        resolve()
      })
    })
    const started = await client.start_job({ toolId, files: [path] })
    await done
    const listed = await client.list_jobs()
    const job = listed.find((entry) => entry.id === started.id)
    if (!job) {
      throw new Error('the mock should keep a finished job')
    }
    return job
  }

  it('JOB-12 criterion 3: removing one finished job keeps the other one and its result', async () => {
    const client = createMockApi({ steps: 1, stepMs: 0 })
    const removed = await runToDone(client, 'compress-pdf', '/docs/report.pdf')
    const kept = await runToDone(client, 'split-pdf', '/docs/annual.pdf')
    const outputs = kept.items.map((entry) => entry.outputs)

    await client.remove_job(removed.id)

    const left = await client.list_jobs()
    expect(left.map((entry) => entry.id)).toEqual([kept.id])
    expect(left[0]?.items.map((entry) => entry.outputs)).toEqual(outputs)
  })

  it('refuses a running job with job-not-finished and an unknown one with job-unknown', async () => {
    const client = createMockApi({ steps: 10, stepMs: 5 })
    const running = await client.start_job({ toolId: 'compress-pdf', files: ['/docs/slow.pdf'] })

    await expect(client.remove_job(running.id)).rejects.toBe('job-not-finished')
    await expect(client.remove_job('missing')).rejects.toBe('job-unknown')

    await client.cancel_job(running.id)
  })
})
