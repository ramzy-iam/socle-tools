import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Job, JobItem } from '@/lib/api/api'
import { useJobsStore } from '@/lib/stores/jobs'
import { addPdfs, mockStartJob, openTool } from '@/test/tool-helpers'
import { renderApp, resetStores } from '@/test/render-app'

function item(patch: Partial<JobItem> & Pick<JobItem, 'path'>): JobItem {
  return {
    state: 'running',
    progress: 0,
    output: null,
    keptOriginal: false,
    largerThanOriginal: false,
    inputSize: 4_200_000,
    outputSize: null,
    error: null,
    ...patch,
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
    await screen.findByRole('heading', { name: /^(Good morning|Good afternoon|Good evening)$/ })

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
    expect(screen.getByRole('navigation', { name: 'Assistants and settings' })).toBeTruthy()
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
    expect(bar.getAttribute('aria-valuetext')).toBe('42 %')
  })

  it('reads a tool progress bar with its value text', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()
    mockStartJob('running')

    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    const bar = await screen.findByRole('progressbar')
    expect(bar.getAttribute('aria-label')).toMatch(/progress$/)
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(bar.getAttribute('aria-valuetext')).toBe('40 %')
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
      useJobsStore.getState().applyProgress('announced', 0, 15)
    })
    expect(announcer.textContent).toBe('Compress video: 10 %')

    act(() => {
      useJobsStore.getState().applyProgress('announced', 0, 19)
    })
    expect(announcer.textContent).toBe('Compress video: 10 %')

    act(() => {
      useJobsStore.getState().applyProgress('announced', 0, 25)
    })
    expect(announcer.textContent).toBe('Compress video: 20 %')

    act(() => {
      useJobsStore.getState().applyDone('announced')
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
})
