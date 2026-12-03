import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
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
      expect(screen.getByRole('radio', { name: new RegExp(`^${label}`) })).toBeTruthy()
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${label}`) }))
      fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

      await waitFor(() => {
        expect(start).toHaveBeenCalledTimes(index + 1)
      })
      expect(startInput(start).options).toMatchObject({ level })
    }
  })
})
