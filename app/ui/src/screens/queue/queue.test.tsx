import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type Job, type JobItem } from '@/lib/api/api'
import { useJobsStore } from '@/lib/stores/jobs'
import { renderApp, resetStores } from '@/test/render-app'
import { addImages } from '@/test/tool-helpers'

const MEGABYTE = 1024 * 1024

function item(patch: Partial<JobItem> & Pick<JobItem, 'path'>): JobItem {
  const merged: JobItem = {
    state: 'queued',
    progress: 0,
    speed: null,
    eta: null,
    finishing: false,
    output: null,
    outputs: [],
    keptOriginal: false,
    largerThanOriginal: false,
    inputSize: 1 * MEGABYTE,
    outputSize: null,
    notice: null,
    error: null,
    ...patch,
  }
  if (merged.outputs.length > 0 || merged.output === null) {
    return merged
  }
  return {
    ...merged,
    outputs: [{ path: merged.output, size: merged.outputSize, keptOriginal: merged.keptOriginal }],
  }
}

function job(patch: Partial<Job> & Pick<Job, 'id' | 'toolId' | 'items'>): Job {
  return {
    state: 'running',
    origin: 'user',
    skipped: 0,
    createdAt: new Date().toISOString(),
    error: null,
    ...patch,
  }
}

async function showQueue(jobs: Job[]): Promise<void> {
  resetStores()
  renderApp('/queue')
  await screen.findByRole('heading', { name: 'Queue' })
  // The shell loads the mock jobs once; seed after that load so the test owns the list.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  act(() => {
    useJobsStore.getState().setJobs(jobs)
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion JOB-01: follow every job in the queue', () => {
  it('JOB-01 criterion 1: a running job shows its tool, files, progress and time left, or "working" when unknown', async () => {
    await showQueue([
      job({
        id: 'running',
        toolId: 'compress-video',
        createdAt: new Date(Date.now() - 30_000).toISOString(),
        items: [item({ path: '/home/me/holiday-video.mov', state: 'running', progress: 42 })],
      }),
      job({
        id: 'unknown',
        toolId: 'download-video',
        items: [item({ path: '/videos/lecture.mp4', state: 'running', progress: null })],
      }),
    ])

    expect(screen.getByText('holiday-video.mov')).toBeTruthy()
    expect(screen.getByText('Compress video')).toBeTruthy()
    const bar = screen.getByRole('progressbar', { name: 'Compress video progress' })
    expect(bar.getAttribute('aria-valuenow')).toBe('42')
    expect(screen.getByText('42%')).toBeTruthy()
    expect(screen.getByText('about 1 minute left')).toBeTruthy()

    expect(screen.getAllByText('Working').length).toBeGreaterThan(0)
    const unknownBar = screen.getByRole('progressbar', { name: 'Download media progress' })
    expect(unknownBar.getAttribute('aria-valuenow')).toBeNull()
  })

  it('JOB-01 criterion 2: two jobs started from two tools both appear in the queue', async () => {
    resetStores()
    const { router } = renderApp('/tools/images/convert-images')
    await screen.findByRole('heading', { name: 'Convert images' })
    await addImages()
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))
    await waitFor(() => {
      expect(useJobsStore.getState().jobs).toHaveLength(1)
    })

    await act(async () => {
      await router.navigate({
        to: '/tools/$categoryId/$toolId',
        params: { categoryId: 'images', toolId: 'compress-images' },
      })
    })
    await screen.findByRole('heading', { name: 'Compress images' })
    await addImages()
    fireEvent.click(screen.getByRole('button', { name: /^Compress \d+ images$/ }))
    await waitFor(() => {
      expect(useJobsStore.getState().jobs).toHaveLength(2)
    })

    await act(async () => {
      await router.navigate({ to: '/queue' })
    })
    await screen.findByRole('heading', { name: 'Queue' })

    expect(screen.getByText('Convert images to JPG')).toBeTruthy()
    expect(screen.getByText('Compress images')).toBeTruthy()

    // The mock keeps running its jobs in the background; stop and forget them so the
    // next test does not find them in the queue.
    await act(async () => {
      for (const started of useJobsStore.getState().jobs) {
        await api.cancel_job(started.id)
      }
      await api.clear_finished()
    })
  })

  it('DL-01: a download shows the title from the link analysis, not the end of the link', async () => {
    await showQueue([
      job({
        id: 'download',
        toolId: 'download-video',
        title: 'How to build a stone wall that lasts',
        items: [item({ path: 'https://www.youtube.com/watch?v=8hP9D6kZseM', state: 'running' })],
      }),
    ])

    expect(screen.getByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(screen.queryByText('watch?v=8hP9D6kZseM')).toBeNull()
  })

  it('DL-09: a running download shows its speed and time left, then Finishing…', async () => {
    await showQueue([
      job({
        id: 'download',
        toolId: 'download-video',
        items: [
          item({
            path: 'https://youtu.be/x',
            state: 'running',
            progress: 42,
            speed: 2_100_000,
            eta: 60,
          }),
        ],
      }),
    ])

    expect(screen.getByText('42%')).toBeTruthy()
    expect(screen.getByText('2.1 MB/s · 1 min left')).toBeTruthy()
    const bar = screen.getByRole('progressbar', { name: 'Download media progress' })
    expect(bar.getAttribute('aria-valuenow')).toBe('42')

    act(() => {
      useJobsStore.getState().applyProgress('download', 0, null, null, null, true)
    })

    expect(screen.getByText('Finishing…')).toBeTruthy()
    const finishingBar = screen.getByRole('progressbar', { name: 'Download media progress' })
    expect(finishingBar.getAttribute('aria-valuenow')).toBeNull()
    expect(finishingBar.firstElementChild?.className).toContain('queue-progress-indeterminate')
  })

  it('shows a running job and a queued job together', async () => {
    await showQueue([
      job({
        id: 'one',
        toolId: 'compress-pdf',
        items: [item({ path: '/docs/report.pdf', state: 'running', progress: 20 })],
      }),
      job({
        id: 'two',
        toolId: 'convert-images',
        state: 'queued',
        items: [item({ path: '/photos/IMG_0001.HEIC', state: 'queued' })],
      }),
    ])

    expect(screen.getByText('report.pdf')).toBeTruthy()
    expect(screen.getByText('IMG_0001.HEIC')).toBeTruthy()
    expect(screen.getByText('Convert images')).toBeTruthy()
    expect(screen.getByText('Waiting')).toBeTruthy()
  })
})

describe('START-15 criterion 6: a waiting job shows an empty bar and percentages have no space', () => {
  it('leaves the queued bar empty and still, and writes 48%', async () => {
    await showQueue([
      job({
        id: 'running',
        toolId: 'compress-video',
        items: [item({ path: '/videos/holiday.mov', state: 'running', progress: 48 })],
      }),
      job({
        id: 'waiting',
        toolId: 'convert-images',
        state: 'queued',
        items: [item({ path: '/photos/IMG_0001.HEIC', state: 'queued', progress: 0 })],
      }),
    ])

    expect(screen.getByText('48%')).toBeTruthy()

    const waitingBar = screen.getByRole('progressbar', { name: 'Convert images progress' })
    expect(waitingBar.getAttribute('aria-valuenow')).toBeNull()
    expect(waitingBar.getAttribute('aria-valuetext')).toBe('Waiting to start')
    expect(waitingBar.children).toHaveLength(0)
    expect(waitingBar.className).not.toContain('queue-progress-indeterminate')
  })
})

describe('criterion MEDIA-01: follow a conversion in the queue', () => {
  it('MEDIA-01 criterion 3: a running conversion shows its progress and time left', async () => {
    // list_jobs carries no progress: the Tauri api gives a running item null until a
    // job-progress event arrives, which the bridge applies to the store.
    await showQueue([
      job({
        id: 'conversion',
        toolId: 'convert-video',
        createdAt: new Date(Date.now() - 30_000).toISOString(),
        items: [item({ path: '/home/you/Videos/clip.mov', state: 'running', progress: null })],
      }),
    ])

    expect(screen.getByText('Convert video')).toBeTruthy()
    expect(screen.getByText('clip.mov')).toBeTruthy()
    expect(
      screen.getByRole('progressbar', { name: 'Convert video progress' }).getAttribute('aria-valuenow'),
    ).toBeNull()

    act(() => {
      useJobsStore.getState().applyProgress('conversion', 0, 42, null, null, false)
    })

    const bar = screen.getByRole('progressbar', { name: 'Convert video progress' })
    expect(bar.getAttribute('aria-valuenow')).toBe('42')
    expect(screen.getByText('42%')).toBeTruthy()
    expect(screen.getByText('about 1 minute left')).toBeTruthy()
  })
})

describe('criterion JOB-02: cancel a job', () => {
  it('stops the job and marks it cancelled', async () => {
    const cancel = vi.spyOn(api, 'cancel_job').mockResolvedValue()
    await showQueue([
      job({
        id: 'cancel-me',
        toolId: 'compress-video',
        items: [item({ path: '/videos/holiday.mov', state: 'running', progress: 10 })],
      }),
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(cancel).toHaveBeenCalledWith('cancel-me')
    })
    expect(screen.getByText('Cancelled')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  })
})

describe('criterion JOB-03: find the result of a job', () => {
  function compressedReport(): Job {
    return job({
      id: 'done',
      toolId: 'compress-pdf',
      state: 'done',
      items: [
        item({
          path: '/docs/report.pdf',
          state: 'done',
          progress: 100,
          inputSize: 4_200_000,
          outputSize: 1_100_000,
          output: '/docs/report-compressed.pdf',
        }),
      ],
    })
  }

  it('JOB-03 criterion 1: Show in folder opens the file manager on the output', async () => {
    const reveal = vi.spyOn(api, 'reveal_in_folder').mockResolvedValue()
    await showQueue([compressedReport()])

    fireEvent.click(screen.getByRole('button', { name: 'Show in folder' }))

    await waitFor(() => {
      expect(reveal).toHaveBeenCalledWith('/docs/report-compressed.pdf')
    })
  })

  it('Show in folder says when the result was moved or deleted', async () => {
    vi.spyOn(api, 'reveal_in_folder').mockRejectedValue('output-missing')
    await showQueue([compressedReport()])

    fireEvent.click(screen.getByRole('button', { name: 'Show in folder' }))

    expect(
      await screen.findByText(
        'This result cannot be found any more. Check that it has not been moved or deleted.',
      ),
    ).toBeTruthy()
  })

  it('JOB-03 criterion 2: a finished job shows its output names and sizes, and the size saved for compression jobs', async () => {
    await showQueue([compressedReport()])

    expect(screen.getByText('report-compressed.pdf')).toBeTruthy()
    expect(screen.getByText('1.1 MB')).toBeTruthy()
    expect(screen.getByText('4.2 MB → 1.1 MB')).toBeTruthy()
  })

  it('PDF-02: an every-page split lists every page and opens their folder', async () => {
    const reveal = vi.spyOn(api, 'reveal_in_folder').mockResolvedValue()
    const pages = Array.from({ length: 7 }, (_, index) => ({
      path: `/docs/report/report-page-0${index + 1}.pdf`,
      size: 1_000,
      keptOriginal: false,
    }))
    await showQueue([
      job({
        id: 'split',
        toolId: 'split-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/report.pdf',
            state: 'done',
            progress: 100,
            inputSize: 7_000,
            output: pages[0].path,
            outputs: pages,
            outputSize: 7_000,
          }),
        ],
      }),
    ])

    expect(screen.getByText('report-page-01.pdf')).toBeTruthy()
    expect(screen.queryByText('report-page-07.pdf')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'and 4 more' }))
    expect(screen.getByText('report-page-07.pdf')).toBeTruthy()
    expect(screen.queryByText(/→/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show in folder' }))

    await waitFor(() => {
      expect(reveal).toHaveBeenCalledWith('/docs/report/report-page-01.pdf')
    })
  })

  it('PDF-03 criterion 3: a result not smaller shows the note and no output', async () => {
    await showQueue([
      job({
        id: 'not-smaller',
        toolId: 'compress-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/scan-contract.pdf',
            state: 'done',
            progress: 100,
            inputSize: 18_400_000,
            outputSize: null,
            output: null,
            notice: { code: 'not-smaller', args: { name: 'scan-contract.pdf' } },
          }),
        ],
      }),
    ])

    expect(
      screen.getByText('scan-contract.pdf is already as small as it can be, so the original was kept.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show in folder' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull()
  })

  it('IMG-02 criterion 3: a result not smaller keeps the original and the queue says so', async () => {
    await showQueue([
      job({
        id: 'kept',
        toolId: 'compress-images',
        state: 'done',
        items: [
          item({
            path: '/photos/optimal.png',
            state: 'done',
            progress: 100,
            inputSize: 352,
            outputSize: 352,
            output: '/photos/optimal-compressed.png',
            keptOriginal: true,
          }),
        ],
      }),
    ])

    expect(screen.getByText('optimal-compressed.png')).toBeTruthy()
    expect(screen.getByText('Original kept — it was already as small as it can be.')).toBeTruthy()
  })
})

describe('criterion IMG-02: a result larger than the original', () => {
  it('notes that the result is larger because the metadata was removed', async () => {
    await showQueue([
      job({
        id: 'larger',
        toolId: 'compress-images',
        state: 'done',
        items: [
          item({
            path: '/photos/tagged.jpg',
            state: 'done',
            progress: 100,
            inputSize: 900,
            outputSize: 1_000,
            output: '/photos/tagged-compressed.jpg',
            largerThanOriginal: true,
          }),
        ],
      }),
    ])

    expect(screen.getByText('tagged-compressed.jpg')).toBeTruthy()
    expect(
      screen.getByText('Slightly larger than the original — the photo details were removed.'),
    ).toBeTruthy()
  })
})

describe('criterion JOB-05: understand an error and what to do', () => {
  it('explains a protected PDF and suggests removing the password', async () => {
    await showQueue([
      job({
        id: 'encrypted',
        toolId: 'merge-pdf',
        state: 'failed',
        error: { code: 'pdf-encrypted', args: { name: 'contract.pdf' } },
        items: [
          item({
            path: '/docs/contract.pdf',
            state: 'failed',
            progress: null,
            error: { code: 'pdf-encrypted', args: { name: 'contract.pdf' } },
          }),
        ],
      }),
    ])

    expect(screen.getByText(/contract.pdf is protected by a password/)).toBeTruthy()
    expect(screen.getByText(/Remove the password first/)).toBeTruthy()
    expect(screen.getByText('Details')).toBeTruthy()
    expect(screen.getByText(/Code: pdf-encrypted/)).toBeTruthy()
  })

  it('names a damaged file and folds the technical details', async () => {
    await showQueue([
      job({
        id: 'damaged',
        toolId: 'convert-images',
        state: 'failed',
        error: { code: 'file-damaged', args: { name: 'IMG_4031.HEIC' } },
        items: [
          item({
            path: '/photos/IMG_4031.HEIC',
            state: 'failed',
            progress: null,
            error: { code: 'file-damaged', args: { name: 'IMG_4031.HEIC' } },
          }),
        ],
      }),
    ])

    expect(screen.getByText('IMG_4031.HEIC')).toBeTruthy()
    expect(screen.getByText(/IMG_4031.HEIC seems damaged/)).toBeTruthy()
    expect(screen.getByText('Details')).toBeTruthy()
    expect(screen.getByText(/Code: file-damaged/)).toBeTruthy()
  })

  it('FEED-04: an unexpected failure offers a report that opens a prefilled issue with the error code', async () => {
    const open = vi.spyOn(api, 'open_external').mockResolvedValue(undefined)
    await showQueue([
      job({
        id: 'report',
        toolId: 'merge-pdf',
        state: 'failed',
        error: { code: 'job-failed', args: {} },
        items: [
          item({
            path: '/docs/contract.pdf',
            state: 'failed',
            progress: null,
            error: { code: 'job-failed', args: {} },
          }),
        ],
      }),
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Report this problem' }))

    await waitFor(() => {
      expect(open).toHaveBeenCalledOnce()
    })
    const reportUrl = String(open.mock.calls[0][0])
    expect(reportUrl).toContain('/issues/new?template=bug_report.yml')
    expect(reportUrl).toContain('version=0.1.0')
    expect(reportUrl).toContain(`system=${encodeURIComponent('windows x86_64')}`)
    expect(reportUrl).toContain('error=job-failed')
    // The report carries the error code, never the file name or path.
    expect(reportUrl).not.toContain('contract.pdf')
    expect(reportUrl).not.toContain('/docs')

    open.mockRestore()
  })
})

describe('criterion JOB-06: process a batch where some files fail', () => {
  function batch(): Job {
    const good = Array.from({ length: 18 }, (_, index) =>
      item({
        path: `/photos/IMG_${String(index + 1).padStart(4, '0')}.HEIC`,
        state: 'done',
        progress: 100,
        output: `/photos/IMG_${String(index + 1).padStart(4, '0')}.jpg`,
        outputSize: 2 * MEGABYTE,
      }),
    )
    const bad = ['IMG_4031.HEIC', 'IMG_4044.HEIC'].map((name) =>
      item({
        path: `/photos/${name}`,
        state: 'failed',
        progress: null,
        error: { code: 'file-damaged', args: { name } },
      }),
    )
    return job({
      id: 'batch',
      toolId: 'convert-images',
      state: 'done',
      skipped: 2,
      items: [...good, ...bad],
    })
  }

  function openBatch(): HTMLElement {
    const toggle = screen.getByRole('button', { name: /^Convert images/ })
    fireEvent.click(toggle)
    return document.getElementById(toggle.getAttribute('aria-controls') ?? '') as HTMLElement
  }

  it('keeps the good results and lists the skipped files with their reason', async () => {
    await showQueue([batch()])

    expect(screen.getByText('and 19 more')).toBeTruthy()
    expect(screen.getByText('2 of 20 skipped')).toBeTruthy()
    expect(screen.getByText('and 15 more')).toBeTruthy()

    const body = openBatch()
    expect(within(body).getByText(/IMG_4031.HEIC seems damaged/)).toBeTruthy()
    expect(within(body).getByText(/IMG_4044.HEIC seems damaged/)).toBeTruthy()
    expect(within(body).getByRole('button', { name: 'Retry 2 skipped files' })).toBeTruthy()
  })

  it('JOB-06 criterion 2: Retry runs only the skipped files again', async () => {
    const retry = vi.spyOn(api, 'retry_items').mockResolvedValue(
      job({
        id: 'retried',
        toolId: 'convert-images',
        items: [
          item({ path: '/photos/IMG_4031.HEIC', state: 'running', progress: 5 }),
          item({ path: '/photos/IMG_4044.HEIC', state: 'running', progress: 5 }),
        ],
      }),
    )
    await showQueue([batch()])
    openBatch()

    fireEvent.click(screen.getByRole('button', { name: 'Retry 2 skipped files' }))

    await waitFor(() => {
      expect(retry).toHaveBeenCalledWith('batch', ['/photos/IMG_4031.HEIC', '/photos/IMG_4044.HEIC'])
    })
    expect(await screen.findByText('and 1 more')).toBeTruthy()
  })

  it('Retry says when there is nothing left to retry', async () => {
    vi.spyOn(api, 'retry_items').mockRejectedValue('nothing-to-retry')
    await showQueue([batch()])
    openBatch()

    fireEvent.click(screen.getByRole('button', { name: 'Retry 2 skipped files' }))

    expect(
      await screen.findByText('These files no longer need to be tried again. Start a new job if needed.'),
    ).toBeTruthy()
  })
})

describe('JOB-10 one simple queue for every tool', () => {
  it('JOB-10 criterion 1: two sections, one row per job with its tool, first file, state and one action; two formats are two jobs', async () => {
    await showQueue([
      job({
        id: 'running',
        toolId: 'convert-images',
        format: 'jpg',
        items: [
          item({ path: '/photos/IMG_0001.HEIC', state: 'running', progress: 40 }),
          item({ path: '/photos/IMG_0002.HEIC', state: 'queued' }),
          item({ path: '/photos/IMG_0003.HEIC', state: 'queued' }),
        ],
      }),
      job({
        id: 'finished-png',
        toolId: 'convert-images',
        format: 'png',
        state: 'done',
        items: [
          item({
            path: '/photos/IMG_0004.HEIC',
            state: 'done',
            progress: 100,
            output: '/photos/IMG_0004.png',
            outputSize: 1_000_000,
          }),
        ],
      }),
    ])

    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-labelledby'))).toEqual([
      'queue-in-progress',
      'queue-finished',
    ])

    const runningTitle = screen.getByText('Convert images to JPG')
    const runningRow = runningTitle.closest('li')
    expect(runningRow).toBeTruthy()
    const running = within(runningRow as HTMLElement)
    expect(running.getByText('IMG_0001.HEIC')).toBeTruthy()
    expect(running.getByText('and 2 more')).toBeTruthy()
    expect(running.getByText('40%')).toBeTruthy()
    expect(running.getByRole('button', { name: 'Cancel' })).toBeTruthy()
    expect(running.queryByRole('button', { name: /Retry|Show in folder/ })).toBeNull()

    const finishedRow = screen.getByText('Convert images to PNG').closest('li')
    expect(finishedRow).toBeTruthy()
    const finished = within(finishedRow as HTMLElement)
    expect(finished.getByText('IMG_0004.HEIC')).toBeTruthy()
    expect(finished.getByText('Done')).toBeTruthy()
    expect(finished.getByRole('button', { name: 'Show in folder' })).toBeTruthy()
    expect(finished.queryByRole('button', { name: /Cancel|Retry/ })).toBeNull()
  })

  it('JOB-10 criterion 2: a long name stays on one line, is cut in the middle with its extension, and shows in full on hover', async () => {
    const longName = 'IMG_20260714_183522_HDR_PORTRAIT_edited.HEIC'
    await showQueue([
      job({
        id: 'long-name',
        toolId: 'compress-images',
        items: [item({ path: `/photos/${longName}`, state: 'running', progress: 10 })],
      }),
    ])

    const name = screen.getByTitle(longName)
    const shown = name.textContent ?? ''
    expect(shown.startsWith('IMG_2026')).toBe(true)
    expect(shown.endsWith('.HEIC')).toBe(true)
    expect(shown).toContain('…')
    expect(shown.length).toBeLessThanOrEqual(36)
    expect(shown).not.toBe(longName)
    expect(name.className).toContain('truncate')
    expect(name.parentElement?.className).toContain('whitespace-nowrap')
  })

  it('JOB-10 criterion 3: Done is plain, only problems and the size gained are coloured, and a failure explains itself under the row', async () => {
    await showQueue([
      job({
        id: 'compressed',
        toolId: 'compress-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/report.pdf',
            state: 'done',
            progress: 100,
            inputSize: 4_200_000,
            outputSize: 1_100_000,
            output: '/docs/report-compressed.pdf',
          }),
        ],
      }),
      job({
        id: 'locked',
        toolId: 'merge-pdf',
        state: 'failed',
        error: { code: 'pdf-encrypted', args: { name: 'contract.pdf' } },
        items: [
          item({
            path: '/docs/contract.pdf',
            state: 'failed',
            progress: null,
            error: { code: 'pdf-encrypted', args: { name: 'contract.pdf' } },
          }),
        ],
      }),
      job({
        id: 'plain',
        toolId: 'split-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/annual.pdf',
            state: 'done',
            progress: 100,
            output: '/docs/annual-page-01.pdf',
          }),
        ],
      }),
    ])

    expect(screen.getByText('4.2 MB → 1.1 MB').className).toContain('text-muted-foreground')
    const gain = screen.getByText('−74%')
    expect(gain.className).toContain('text-success-text')

    const failed = screen.getByText('Failed')
    expect(failed.className).toContain('text-destructive-text')
    const problem = screen.getByText(/contract.pdf is protected by a password/)
    expect(problem.className).toContain('text-foreground')
    expect(problem.className).not.toContain('text-destructive-text')

    const plainRow = screen.getByText('Split PDF').closest('li') as HTMLElement
    const done = within(plainRow).getByText('Done')
    expect(done.className).not.toMatch(/text-(destructive|success|warning)/)
    expect(done.parentElement?.children).toHaveLength(1)
  })

  it('JOB-10 criterion 4: finished jobs list failed first, then done with skipped files, then done, and cancelled last', async () => {
    await showQueue([
      job({
        id: 'done-first-in-time',
        toolId: 'split-pdf',
        state: 'done',
        createdAt: '2026-01-01T00:00:00.000Z',
        items: [
          item({
            path: '/docs/annual.pdf',
            state: 'done',
            progress: 100,
            output: '/docs/annual-page-01.pdf',
          }),
        ],
      }),
      job({
        id: 'done-with-skipped',
        toolId: 'compress-images',
        state: 'done',
        skipped: 1,
        createdAt: '2026-01-02T00:00:00.000Z',
        items: [
          item({
            path: '/photos/broken.heic',
            state: 'failed',
            progress: null,
            error: { code: 'file-damaged', args: { name: 'broken.heic' } },
          }),
          item({
            path: '/photos/good.heic',
            state: 'done',
            progress: 100,
            output: '/photos/good-compressed.heic',
          }),
        ],
      }),
      job({
        id: 'cancelled',
        toolId: 'compress-video',
        state: 'cancelled',
        createdAt: '2026-01-03T00:00:00.000Z',
        items: [item({ path: '/videos/clip.mov', state: 'cancelled', progress: null })],
      }),
      job({
        id: 'failed-last-in-time',
        toolId: 'merge-pdf',
        state: 'failed',
        createdAt: '2026-01-04T00:00:00.000Z',
        error: { code: 'pdf-encrypted', args: { name: 'locked.pdf' } },
        items: [
          item({
            path: '/docs/locked.pdf',
            state: 'failed',
            progress: null,
            error: { code: 'pdf-encrypted', args: { name: 'locked.pdf' } },
          }),
        ],
      }),
    ])

    const finished = screen.getByRole('region', { name: 'Finished' })
    const titles = Array.from(finished.querySelectorAll(':scope > ul > li')).map(
      (row) => row.querySelector('b')?.textContent,
    )
    expect(titles).toEqual(['Merge PDF', 'Compress images', 'Split PDF', 'Compress video'])
  })

  it('JOB-10 criterion 5: a multi-file row opens to files with their kind, problems and running first, the rest summed by state', async () => {
    await showQueue([
      job({
        id: 'batch',
        toolId: 'convert-images',
        items: [
          item({ path: '/photos/one.jpg', state: 'done', progress: 100, output: '/photos/one-out.jpg' }),
          item({ path: '/docs/two.pdf', state: 'done', progress: 100, output: '/docs/two-out.pdf' }),
          item({ path: '/audio/five.mp3', state: 'done', progress: 100, output: '/audio/five-out.mp3' }),
          item({ path: '/videos/three.mp4', state: 'running', progress: 30 }),
          item({ path: '/photos/four.jpg', state: 'done', progress: 100, output: '/photos/four-out.jpg' }),
          item({
            path: '/photos/six.jpg',
            state: 'failed',
            progress: null,
            error: { code: 'file-damaged', args: { name: 'six.jpg' } },
          }),
          item({ path: '/photos/seven.jpg', state: 'done', progress: 100, output: '/photos/seven-out.jpg' }),
          item({ path: '/photos/eight.jpg', state: 'done', progress: 100, output: '/photos/eight-out.jpg' }),
        ],
      }),
    ])

    const toggle = screen.getByRole('button', { name: /Convert images/ })
    fireEvent.click(toggle)
    const body = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(body).toBeTruthy()
    const rows = within(body as HTMLElement).getAllByRole('listitem')

    expect(rows).toHaveLength(6)
    expect(rows[0]?.textContent).toContain('six.jpg')
    expect(rows[1]?.textContent).toContain('three.mp4')
    expect(within(body as HTMLElement).getAllByText('Photo').length).toBeGreaterThan(0)
    expect(within(body as HTMLElement).getByText('Video')).toBeTruthy()
    expect(within(body as HTMLElement).getByText('PDF')).toBeTruthy()
    expect(within(body as HTMLElement).getByText('Audio')).toBeTruthy()

    const rest = within(body as HTMLElement).getByText('3 more files')
    expect(rest.parentElement?.lastElementChild?.textContent).toBe('Done')

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(screen.getByText('and 7 more'))
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('JOB-12 remove finished jobs from the queue', () => {
  function finished(id: string, toolId: string, path: string, output: string): Job {
    return job({
      id,
      toolId,
      state: 'done',
      items: [item({ path, state: 'done', progress: 100, output })],
    })
  }

  function running(): Job {
    return job({
      id: 'running',
      toolId: 'compress-video',
      items: [item({ path: '/videos/clip.mov', state: 'running', progress: 10 })],
    })
  }

  it('JOB-12 criterion 1: hovering or focusing a finished row reveals a remove button that removes just that job', async () => {
    const kept = finished('kept', 'split-pdf', '/docs/annual.pdf', '/docs/annual-page-01.pdf')
    const removed = finished('removed', 'compress-pdf', '/docs/report.pdf', '/docs/report-compressed.pdf')
    const active = running()
    const remove = vi.spyOn(api, 'remove_job').mockResolvedValue()
    const list = vi.spyOn(api, 'list_jobs').mockResolvedValue([active, kept])
    await showQueue([active, removed, kept])

    const activeRow = screen.getByText('Compress video').closest('li') as HTMLElement
    expect(within(activeRow).queryByRole('button', { name: /^Remove/ })).toBeNull()

    const row = screen.getByText('Compress PDF').closest('li') as HTMLElement
    const button = within(row).getByRole('button', { name: 'Remove Compress PDF from the list' })
    expect(button.getAttribute('title')).toBe('Remove from the list')
    expect(button.className).toContain('opacity-0')
    expect(button.className).toContain('group-hover/row:opacity-100')
    expect(button.className).toContain('group-focus-within/row:opacity-100')

    fireEvent.click(button)

    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith('removed')
    })
    await waitFor(() => {
      expect(list).toHaveBeenCalled()
    })
    await waitFor(() => {
      expect(screen.queryByText('report-compressed.pdf')).toBeNull()
    })
    expect(screen.getByText('annual-page-01.pdf')).toBeTruthy()
    expect(screen.getByText('Compress video')).toBeTruthy()
  })

  it('JOB-12 criterion 2: Clear finished removes every finished job at once', async () => {
    const clear = vi.spyOn(api, 'clear_finished').mockResolvedValue()
    await showQueue([
      running(),
      finished('done', 'split-pdf', '/docs/annual.pdf', '/docs/annual-page-01.pdf'),
      job({
        id: 'failed',
        toolId: 'merge-pdf',
        state: 'failed',
        error: { code: 'pdf-encrypted', args: { name: 'locked.pdf' } },
        items: [
          item({
            path: '/docs/locked.pdf',
            state: 'failed',
            progress: null,
            error: { code: 'pdf-encrypted', args: { name: 'locked.pdf' } },
          }),
        ],
      }),
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Clear finished' }))

    await waitFor(() => {
      expect(clear).toHaveBeenCalledTimes(1)
    })
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Finished' })).toBeNull()
    })
    expect(screen.getByText('Compress video')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Clear finished' })).toBeNull()
  })

  it('JOB-12 criterion 3: removing a job or clearing finished never opens or deletes a result file', async () => {
    const reveal = vi.spyOn(api, 'reveal_in_folder').mockResolvedValue()
    const remove = vi.spyOn(api, 'remove_job').mockResolvedValue()
    const clear = vi.spyOn(api, 'clear_finished').mockResolvedValue()
    const kept = finished('kept', 'split-pdf', '/docs/annual.pdf', '/docs/annual-page-01.pdf')
    vi.spyOn(api, 'list_jobs').mockResolvedValue([kept])
    await showQueue([
      finished('removed', 'compress-pdf', '/docs/report.pdf', '/docs/report-compressed.pdf'),
      kept,
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Remove Compress PDF from the list' }))

    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith('removed')
    })
    expect(screen.getByText('annual-page-01.pdf')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear finished' }))

    await waitFor(() => {
      expect(clear).toHaveBeenCalledTimes(1)
    })
    expect(reveal).not.toHaveBeenCalled()
  })
})

describe('JOB-13 open results saved in several folders', () => {
  it('JOB-13 criterion 1: hovering Show in folder shows the folder where the results were saved', async () => {
    await showQueue([
      job({
        id: 'one-folder',
        toolId: 'compress-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/report.pdf',
            state: 'done',
            progress: 100,
            output: '/docs/report-compressed.pdf',
          }),
        ],
      }),
    ])

    expect(screen.getByRole('button', { name: 'Show in folder' }).getAttribute('title')).toBe('/docs')
  })

  it('JOB-13 criterion 2: results in several folders read Show folders and open the chosen one', async () => {
    const reveal = vi.spyOn(api, 'reveal_in_folder').mockResolvedValue()
    await showQueue([
      job({
        id: 'several-folders',
        toolId: 'convert-images',
        state: 'done',
        items: [
          item({
            path: '/photos/one.heic',
            state: 'done',
            progress: 100,
            output: '/photos/one.jpg',
          }),
          item({
            path: '/backup/two.heic',
            state: 'done',
            progress: 100,
            output: '/backup/two.jpg',
          }),
        ],
      }),
    ])

    expect(screen.queryByRole('button', { name: 'Show in folder' })).toBeNull()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Show folders' }), {
      button: 0,
      ctrlKey: false,
    })

    expect(await screen.findByRole('menuitem', { name: /\/photos/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: /\/backup/ }))

    await waitFor(() => {
      expect(reveal).toHaveBeenCalledWith('/backup/two.jpg')
    })
  })
})

describe('JOB-11 skip the files a tool cannot process and retry only those', () => {
  function skippedJob(skipped: number, total: number): Job {
    const bad = Array.from({ length: skipped }, (_, index) => {
      const name = `IMG_${4031 + index}.HEIC`
      return item({
        path: `/photos/${name}`,
        state: 'failed',
        progress: null,
        error: { code: 'file-damaged', args: { name } },
      })
    })
    const good = Array.from({ length: total - skipped }, (_, index) =>
      item({
        path: `/photos/IMG_${5000 + index}.HEIC`,
        state: 'done',
        progress: 100,
        output: `/photos/IMG_${5000 + index}.jpg`,
      }),
    )
    return job({
      id: 'privacy',
      toolId: 'compress-images',
      state: 'done',
      skipped,
      items: [...bad, ...good],
    })
  }

  function openRow(): HTMLElement {
    const toggle = screen.getByRole('button', { name: /^Compress images/ })
    fireEvent.click(toggle)
    return document.getElementById(toggle.getAttribute('aria-controls') ?? '') as HTMLElement
  }

  it('JOB-11 criterion 1: a done job says how many files were skipped, with their reason and a Retry in the opened body', async () => {
    await showQueue([skippedJob(1, 2)])

    const row = screen.getByText('Compress images').closest('li') as HTMLElement
    const done = within(row).getByText('Done')
    expect(done.parentElement?.children).toHaveLength(2)
    const summary = within(row).getByText('1 of 2 skipped')
    expect(summary.className).toContain('text-warning-text')

    const body = openRow()
    const skipped = within(body).getByText('Skipped')
    expect(skipped.className).toContain('text-warning-text')
    expect(within(body).getByText(/IMG_4031.HEIC seems damaged/)).toBeTruthy()
    expect(within(body).getByRole('button', { name: 'Retry 1 skipped file' })).toBeTruthy()
  })

  it('JOB-11 criterion 1: two skipped files read "2 of 3 skipped" and offer to retry both', async () => {
    await showQueue([skippedJob(2, 3)])

    const row = screen.getByText('Compress images').closest('li') as HTMLElement
    expect(within(row).getByText('2 of 3 skipped')).toBeTruthy()

    const body = openRow()
    expect(within(body).getAllByText('Skipped')).toHaveLength(2)
    expect(within(body).getByRole('button', { name: 'Retry 2 skipped files' })).toBeTruthy()
  })

  it('JOB-11 criterion 2: a combining tool fails the whole job with the reason and retries it whole', async () => {
    const retry = vi.spyOn(api, 'retry_items').mockResolvedValue(
      job({
        id: 'retried',
        toolId: 'merge-pdf',
        items: [item({ path: '/docs/contract.pdf', state: 'running', progress: 5 })],
      }),
    )
    const password = { code: 'pdf-encrypted', args: { name: 'contract.pdf' } }
    await showQueue([
      job({
        id: 'merge',
        toolId: 'merge-pdf',
        state: 'failed',
        error: password,
        items: [
          item({ path: '/docs/contract.pdf', state: 'failed', progress: null, error: password }),
          item({ path: '/docs/annex-a.pdf', state: 'failed', progress: null, error: password }),
        ],
      }),
    ])

    const row = screen.getByText('Merge PDF').closest('li') as HTMLElement
    const failed = within(row).getByText('Failed')
    expect(failed.className).toContain('text-destructive-text')
    expect(within(row).getByText(/contract.pdf is protected by a password/)).toBeTruthy()
    expect(within(row).queryByText(/skipped/)).toBeNull()

    fireEvent.click(within(row).getByRole('button', { name: 'Retry' }))

    await waitFor(() => {
      expect(retry).toHaveBeenCalledWith('merge', ['/docs/contract.pdf', '/docs/annex-a.pdf'])
    })
  })

  it('JOB-11 criterion 3: Retry on a done job runs only the skipped files as a new job, and the row keeps Show in folder', async () => {
    vi.spyOn(api, 'reveal_in_folder').mockResolvedValue()
    const retry = vi.spyOn(api, 'retry_items').mockResolvedValue(
      job({
        id: 'retried',
        toolId: 'compress-images',
        items: [item({ path: '/photos/IMG_4031.HEIC', state: 'running', progress: 5 })],
      }),
    )
    await showQueue([skippedJob(1, 2)])

    const row = screen.getByText('Compress images').closest('li') as HTMLElement
    expect(within(row).getByRole('button', { name: 'Show in folder' })).toBeTruthy()
    expect(within(row).queryByRole('button', { name: /Retry/ })).toBeNull()

    const body = openRow()
    fireEvent.click(within(body).getByRole('button', { name: 'Retry 1 skipped file' }))

    await waitFor(() => {
      expect(retry).toHaveBeenCalledWith('privacy', ['/photos/IMG_4031.HEIC'])
    })
    expect(screen.getByRole('button', { name: 'Show in folder' })).toBeTruthy()
  })
})

describe('queue layout: empty state', () => {
  it('says nothing is running and offers to browse all tools', async () => {
    resetStores()
    renderApp('/queue')

    expect(await screen.findByText('Nothing running')).toBeTruthy()
    const browse = screen.getByRole('link', { name: 'Browse all tools' })
    expect(browse.getAttribute('href')).toBe('/tools')
  })
})

describe('NO-MCP: AI assistants are not part of the app', () => {
  it('NO-MCP criterion 3: an assistant-origin job shows the same row without an Assistant label', async () => {
    await showQueue([
      job({
        id: 'assistant',
        toolId: 'convert-images',
        origin: 'assistant',
        items: [
          item({ path: '/photos/IMG_5101.HEIC', state: 'running', progress: 20 }),
          item({ path: '/photos/IMG_5102.HEIC', state: 'queued' }),
        ],
      }),
    ])

    const row = screen.getByText('Convert images').closest('li') as HTMLElement
    expect(within(row).queryByText('Assistant')).toBeNull()
    expect(within(row).getByText('IMG_5101.HEIC')).toBeTruthy()
    expect(within(row).getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })
})

describe('JOB-14 read the queue at a glance', () => {
  function rowOf(toolName: string): HTMLElement {
    return screen.getByText(toolName).closest('li') as HTMLElement
  }

  function failedJob(id: string, toolId: string, code: string): Job {
    const error = { code, args: { name: 'report.pdf' } }
    return job({
      id,
      toolId,
      state: 'failed',
      error,
      items: [item({ path: '/docs/report.pdf', state: 'failed', progress: null, error })],
    })
  }

  it('JOB-14 criterion 1: the tool name leads, and state and actions sit in content-sized columns shared by every row', async () => {
    await showQueue([
      job({
        id: 'done',
        toolId: 'split-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/annual.pdf',
            state: 'done',
            progress: 100,
            output: '/docs/annual-page-01.pdf',
          }),
        ],
      }),
    ])

    const row = rowOf('Split PDF')
    expect(row.className).toContain('grid-cols-subgrid')
    const list = row.parentElement as HTMLElement
    expect(list.className).toContain('grid-cols-[4px_36px_minmax(0,1fr)_auto_auto_0px]')
    expect(screen.getByText('Split PDF').className).toContain('text-[length:var(--text-md)]')
    // No fixed width anywhere in the row: "Afficher dans le dossier" must fit as well as "Show in folder".
    expect(row.querySelector('[class*="w-44"]')).toBeNull()
    expect(within(row).getByRole('button', { name: 'Show in folder' })).toBeTruthy()
  })

  it('JOB-14 criterion 2: each state has an icon; Done keeps normal text with a green check, Waiting and Cancelled are grey, a running job is Pine', async () => {
    await showQueue([
      job({
        id: 'running',
        toolId: 'compress-pdf',
        items: [item({ path: '/docs/report.pdf', state: 'running', progress: 40 })],
      }),
      job({
        id: 'waiting',
        toolId: 'convert-images',
        state: 'queued',
        items: [item({ path: '/photos/IMG_0001.HEIC', state: 'queued' })],
      }),
      job({
        id: 'done',
        toolId: 'split-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/annual.pdf',
            state: 'done',
            progress: 100,
            output: '/docs/annual-page-01.pdf',
          }),
        ],
      }),
      job({
        id: 'cancelled',
        toolId: 'merge-pdf',
        state: 'cancelled',
        items: [item({ path: '/docs/a.pdf', state: 'cancelled', progress: null })],
      }),
    ])

    const done = within(rowOf('Split PDF')).getByText('Done')
    expect(done.className).toContain('text-foreground')
    expect(done.querySelector('svg')?.getAttribute('class')).toContain('text-success')

    for (const label of ['Waiting', 'Cancelled']) {
      const state = screen.getByText(label)
      expect(state.className).toContain('text-muted-foreground')
      expect(state.querySelector('svg')).toBeTruthy()
    }

    const runningTile = rowOf('Compress PDF').firstElementChild as HTMLElement
    expect(runningTile.className).toContain('bg-primary-soft')
    const doneTile = rowOf('Split PDF').firstElementChild as HTMLElement
    expect(doneTile.className).not.toContain('bg-primary-soft')
  })

  it('JOB-14 criterion 3: a known error shows its fix with Retry and Details, and only an unexpected one offers a report', async () => {
    await showQueue([
      failedJob('known', 'merge-pdf', 'pdf-encrypted'),
      failedJob('unexpected', 'compress-pdf', 'job-failed'),
    ])

    const known = rowOf('Merge PDF')
    expect(within(known).getByText(/report.pdf is protected by a password/)).toBeTruthy()
    expect(within(known).getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(within(known).getByText('Details')).toBeTruthy()
    expect(within(known).queryByRole('button', { name: 'Report this problem' })).toBeNull()

    const unexpected = rowOf('Compress PDF')
    expect(within(unexpected).getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(within(unexpected).getByRole('button', { name: 'Report this problem' })).toBeTruthy()
  })

  it('JOB-14 criterion 4: a job that produced 12 files lists 3, then "and 9 more"', async () => {
    const pages = Array.from({ length: 12 }, (_, index) => ({
      path: `/docs/report/report-page-${String(index + 1).padStart(2, '0')}.pdf`,
      size: 1_000,
      keptOriginal: false,
    }))
    await showQueue([
      job({
        id: 'split',
        toolId: 'split-pdf',
        state: 'done',
        items: [
          item({
            path: '/docs/report.pdf',
            state: 'done',
            progress: 100,
            output: pages[0].path,
            outputs: pages,
            outputSize: 12_000,
          }),
        ],
      }),
    ])

    expect(screen.getByText('report-page-03.pdf')).toBeTruthy()
    expect(screen.queryByText('report-page-04.pdf')).toBeNull()
    expect(screen.getByRole('button', { name: 'and 9 more' })).toBeTruthy()
  })

  it('FEED-05 criteria 1 and 3: an unexpected failure offers the email report with its error code and no file name', async () => {
    const email = vi.spyOn(api, 'open_email_report').mockResolvedValue(undefined)
    await showQueue([
      failedJob('known', 'merge-pdf', 'pdf-encrypted'),
      failedJob('unexpected', 'compress-pdf', 'job-failed'),
    ])

    expect(within(rowOf('Merge PDF')).queryByRole('button', { name: 'Send by email' })).toBeNull()
    fireEvent.click(within(rowOf('Compress PDF')).getByRole('button', { name: 'Send by email' }))

    await waitFor(() => {
      expect(email).toHaveBeenCalledOnce()
    })
    const [, body] = email.mock.calls[0]
    expect(body).toContain('Error code: job-failed')
    expect(body).not.toContain('report.pdf')
    expect(body).not.toContain('/docs')
    email.mockRestore()
  })
})
