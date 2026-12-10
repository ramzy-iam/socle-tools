import { act, fireEvent, screen, waitFor } from '@testing-library/react'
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
    const unknownBar = screen.getByRole('progressbar', { name: 'Download video progress' })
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

    expect(screen.getByText('Convert images')).toBeTruthy()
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

  it('JOB-01 criterion 3: a job started by an assistant shows the Assistant label', async () => {
    await showQueue([
      job({
        id: 'assistant',
        toolId: 'download-video',
        origin: 'assistant',
        items: [item({ path: '/videos/lecture.mp4', state: 'running', progress: null })],
      }),
    ])

    expect(screen.getByText('Assistant')).toBeTruthy()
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
    expect(screen.getByText('Queued')).toBeTruthy()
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
      useJobsStore.getState().applyProgress('conversion', 0, 42)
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

    expect(screen.getByText('7 results')).toBeTruthy()
    expect(screen.getByText('report-page-01.pdf')).toBeTruthy()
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

  it('opens the report from a failed job', async () => {
    await showQueue([
      job({
        id: 'report',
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

    fireEvent.click(screen.getByRole('link', { name: 'Report this problem' }))

    expect(await screen.findByRole('heading', { name: 'Something not working?' })).toBeTruthy()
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
    return job({ id: 'batch', toolId: 'convert-images', state: 'done', items: [...good, ...bad] })
  }

  it('keeps the good results and lists the failures with their reason', async () => {
    await showQueue([batch()])

    expect(screen.getByText('18 of 20 files')).toBeTruthy()
    expect(screen.getByText('18 results')).toBeTruthy()
    expect(screen.getByText(/IMG_4031.HEIC seems damaged/)).toBeTruthy()
    expect(screen.getByText(/IMG_4044.HEIC seems damaged/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry 2' })).toBeTruthy()
  })

  it('JOB-06 criterion 2: Retry runs only the failed item again', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Retry 2' }))

    await waitFor(() => {
      expect(retry).toHaveBeenCalledWith('batch', ['/photos/IMG_4031.HEIC', '/photos/IMG_4044.HEIC'])
    })
    expect(await screen.findByText('2 files')).toBeTruthy()
  })

  it('Retry says when there is nothing left to retry', async () => {
    vi.spyOn(api, 'retry_items').mockRejectedValue('nothing-to-retry')
    await showQueue([batch()])

    fireEvent.click(screen.getByRole('button', { name: 'Retry 2' }))

    expect(
      await screen.findByText('These files no longer need to be tried again. Start a new job if needed.'),
    ).toBeTruthy()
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
