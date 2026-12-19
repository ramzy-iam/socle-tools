import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type Job, type StartJobInput } from '@/lib/api/api'
import { operationOf } from '@/lib/catalog'
import { useJobsStore } from '@/lib/stores/jobs'
import { addPdfs, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-03 compress a PDF', () => {
  it('PDF-03 criterion 1: Recommended is the default and is sent with pdf_compress', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    expect(screen.getByRole('radio', { name: /^Recommended/ }).getAttribute('aria-checked')).toBe('true')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(operationOf('compress-pdf')).toBe('pdf_compress')
    expect(startInput(start).toolId).toBe('compress-pdf')
    expect(startInput(start).options).toMatchObject({ level: 'recommended' })
  })

  it('PDF-03 criterion 2: Light, Recommended and Strong send their level', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    const start = mockStartJob('done')
    const levels = [
      { label: 'Light', level: 'light' },
      { label: 'Recommended', level: 'recommended' },
      { label: 'Strong', level: 'strong' },
    ] as const

    for (const [index, { label, level }] of levels.entries()) {
      if (index > 0) {
        await addPdfs()
      }
      expect(screen.getByRole('radio', { name: new RegExp(`^${label}`) })).toBeTruthy()
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${label}`) }))
      fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

      await waitFor(() => {
        expect(start).toHaveBeenCalledTimes(index + 1)
      })
      expect(startInput(start).options).toMatchObject({ level })
    }
  })

  it('JOB-15 criteria 1-2: after Compress the page is empty and ready, and a second Compress starts a second job', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    let call = 0
    const start = vi
      .spyOn(api, 'start_job')
      .mockImplementation(async (input: StartJobInput): Promise<Job> => {
        call += 1
        return {
          id: `test-${input.toolId}-${call}`,
          toolId: input.toolId,
          state: 'running',
          origin: input.origin ?? 'user',
          skipped: 0,
          createdAt: new Date().toISOString(),
          error: null,
          items: input.files.map((path) => ({
            path,
            state: 'running',
            progress: 40,
            speed: null,
            eta: null,
            finishing: false,
            output: null,
            outputs: [],
            keptOriginal: false,
            largerThanOriginal: false,
            inputSize: 1_000_000,
            outputSize: null,
            notice: null,
            error: null,
          })),
        }
      })

    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalledTimes(1)
    })
    // The files are cleared, the add control and the preset stay usable, and the progress shows.
    expect(screen.queryByTestId('file-row')).toBeNull()
    expect((screen.getByRole('button', { name: 'Add PDFs' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByRole('radio', { name: /^Recommended/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('progressbar', { name: 'Compress PDF progress' })).toBeTruthy()

    // Adding files again and Compress starts a second job; both stay in the queue.
    await addPdfs()
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalledTimes(2)
    })
    expect(useJobsStore.getState().jobs).toHaveLength(2)
  })
})
