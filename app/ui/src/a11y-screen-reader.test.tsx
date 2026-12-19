import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type Job, type JobItem } from '@/lib/api/api'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'
import { useJobsStore } from '@/lib/stores/jobs'
import { addImages, addPdfs, mockStartJob, openTool } from '@/test/tool-helpers'
import { renderApp, resetStores } from '@/test/render-app'

function item(patch: Partial<JobItem> & Pick<JobItem, 'path'>): JobItem {
  const merged: JobItem = {
    state: 'running',
    progress: 0,
    speed: null,
    eta: null,
    finishing: false,
    output: null,
    outputs: [],
    keptOriginal: false,
    largerThanOriginal: false,
    inputSize: 4_200_000,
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
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  act(() => {
    useJobsStore.getState().setJobs(jobs)
  })
}

function accessibleName(element: HTMLElement): string {
  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy) {
    return labelledBy
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim()
  }
  return (
    element.getAttribute('aria-label') ??
    element.textContent ??
    element.getAttribute('title') ??
    ''
  ).trim()
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion 2: every control has a meaningful label and progress is announced', () => {
  it('names every button, link and field on Home and in the sidebar', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: /^Home$/ })

    const controls = Array.from(
      document.querySelectorAll<HTMLElement>(
        'button, a[href], input, [role="switch"], [role="combobox"], summary',
      ),
    )
    expect(controls.length).toBeGreaterThan(10)

    const unnamed = controls.filter((control) => accessibleName(control).length === 0)
    expect(unnamed.map((control) => control.outerHTML)).toEqual([])
  })

  it('names every control on a tool screen', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    const controls = Array.from(
      document.querySelectorAll<HTMLElement>('button, a[href], input, [role="radio"], [role="switch"]'),
    )
    const unnamed = controls.filter((control) => accessibleName(control).length === 0)
    expect(unnamed.map((control) => control.outerHTML)).toEqual([])
  })

  it('uses navigation and main landmarks with one first-level heading', async () => {
    resetStores()
    renderApp('/')
    const main = await screen.findByRole('main', { name: 'Main content' })

    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Settings' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

    const mainHeadings = within(main).getAllByRole('heading')
    expect(mainHeadings[0]?.tagName).toBe('H1')
  })

  it('keeps headings in order on a tool screen', async () => {
    openTool('pdf', 'compress-pdf')
    await screen.findByRole('heading', { level: 1 })
    const levels = within(screen.getByRole('main'))
      .getAllByRole('heading')
      .map((heading) => Number(heading.tagName.slice(1)))

    expect(levels[0]).toBe(1)
    for (let index = 1; index < levels.length; index += 1) {
      expect(levels[index] - levels[index - 1]).toBeLessThanOrEqual(1)
    }
  })

  it('reads the queue progress bar with a label, a value and its text', async () => {
    await showQueue([
      job({
        id: 'running',
        toolId: 'compress-video',
        items: [item({ path: '/home/me/holiday-video.mov', progress: 42 })],
      }),
    ])

    const bar = screen.getByRole('progressbar', { name: 'Compress video progress' })
    expect(bar.getAttribute('aria-valuemin')).toBe('0')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
    expect(bar.getAttribute('aria-valuenow')).toBe('42')
    expect(bar.getAttribute('aria-valuetext')).toBe('42%')
  })

  it('reads a tool progress bar with its value text', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()
    mockStartJob('running')

    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    const bar = await screen.findByRole('progressbar')
    expect(bar.getAttribute('aria-label')).toMatch(/progress$/)
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(bar.getAttribute('aria-valuetext')).toBe('40%')
  })

  it('announces progress at most every ten percent, then the completion', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('main')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    const announcer = screen.getByTestId('job-announcer')
    expect(announcer.getAttribute('aria-live')).toBe('polite')

    act(() => {
      useJobsStore.getState().setJobs([
        job({
          id: 'announced',
          toolId: 'compress-video',
          items: [item({ path: '/home/me/holiday.mov', progress: 4 })],
        }),
      ])
    })
    expect(announcer.textContent).toBe('')

    act(() => {
      useJobsStore.getState().applyProgress('announced', 0, 15, null, null, false)
    })
    expect(announcer.textContent).toBe('Compress video: 10%')

    act(() => {
      useJobsStore.getState().applyProgress('announced', 0, 19, null, null, false)
    })
    expect(announcer.textContent).toBe('Compress video: 10%')

    act(() => {
      useJobsStore.getState().applyProgress('announced', 0, 25, null, null, false)
    })
    expect(announcer.textContent).toBe('Compress video: 20%')

    act(() => {
      useJobsStore.getState().applyDone('announced', 0)
    })
    await waitFor(() => {
      expect(announcer.textContent).toBe('Compress video: done, 1 file saved')
    })
  })

  it('announces a failure once', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('main')

    act(() => {
      useJobsStore.getState().setJobs([
        job({
          id: 'failing',
          toolId: 'merge-pdf',
          items: [item({ path: '/docs/a.pdf', progress: 30 })],
        }),
      ])
    })

    act(() => {
      useJobsStore.getState().applyFailed('failing', { code: 'job-failed', args: {} })
    })

    expect(screen.getByTestId('job-announcer').textContent).toBe('Merge PDF: stopped')
  })

  it('exposes the Home search as a combobox with a named listbox, named options and aria-activedescendant', async () => {
    resetStores()
    renderApp('/')
    const input = await screen.findByRole('combobox', { name: 'What do you want to do?' })

    fireEvent.change(input, { target: { value: 'smaller' } })

    const listbox = await screen.findByRole('listbox', { name: 'Matching tools' })
    const options = within(listbox).getAllByRole('option')
    expect(options.length).toBeGreaterThan(0)
    for (const option of options) {
      expect(accessibleName(option).length).toBeGreaterThan(0)
    }

    expect(input.getAttribute('aria-controls')).toBe(listbox.id)
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id)
    expect(options[0].getAttribute('aria-selected')).toBe('true')
  })

  it('puts the unreadable dropped files message in a live region', async () => {
    resetStores()
    useDroppedFilesStore.getState().setFiles([
      {
        path: 'C:\\Users\\you\\Documents\\Holidays',
        kind: 'other',
        format: null,
        error: 'file-not-regular',
      },
    ])
    renderApp('/dropped')
    await screen.findByRole('heading', { name: 'What do you want to do?' })

    const status = screen.getByRole('status')
    expect(status.textContent).toContain('Socle Tools could not open Holidays')
  })

  it('announces the message when Show in folder is refused', async () => {
    vi.spyOn(api, 'reveal_in_folder').mockRejectedValue('output-missing')
    await showQueue([
      job({
        id: 'done',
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

    fireEvent.click(screen.getByRole('button', { name: 'Show in folder' }))

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('This result cannot be found any more')
    })
  })

  it('announces the message when Retry is refused', async () => {
    vi.spyOn(api, 'retry_items').mockRejectedValue('nothing-to-retry')
    await showQueue([
      job({
        id: 'retry',
        toolId: 'convert-images',
        state: 'failed',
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

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('These files no longer need to be tried again')
    })
  })

  it('reads the destination folder with the output Change button', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    const change = screen.getByRole('button', { name: 'Change' })
    const describedBy = change.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()

    const destination = describedBy ? document.getElementById(describedBy) : null
    expect(destination?.textContent).toBe('Saved next to the originals, never overwritten')
  })

  it('announces the new position after a keyboard move in Merge PDF and Images to PDF', async () => {
    const cases = [
      {
        open: () => openTool('pdf', 'merge-pdf'),
        add: addPdfs,
        first: 'report-2026.pdf',
        total: 3,
      },
      {
        open: () => openTool('pdf', 'images-pdf'),
        add: addImages,
        first: 'IMG_4012.HEIC',
        total: 8,
      },
    ]

    for (const entry of cases) {
      const view = entry.open()
      await entry.add()

      const handle = screen.getByRole('button', { name: `Move ${entry.first}` })
      const hintId = handle.getAttribute('aria-describedby')
      expect(hintId).toBeTruthy()
      expect(document.getElementById(hintId ?? '')?.textContent).toBe(
        'Use the up and down arrow keys to move this file.',
      )

      fireEvent.keyDown(handle, { key: 'ArrowDown' })
      expect(screen.getByTestId('file-move-announcer').textContent).toBe(
        `${entry.first} is now at position 2 of ${entry.total}.`,
      )
      view.unmount()
    }
  })
})
