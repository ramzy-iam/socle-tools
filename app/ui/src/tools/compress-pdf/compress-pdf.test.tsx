import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addPdfs, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-03 compress a PDF', () => {
  it('makes a PDF much smaller with the Recommended level by default', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    expect(screen.getByRole('radio', { name: /^Recommended/ }).getAttribute('aria-checked')).toBe('true')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ level: 'recommended' })
  })

  it('offers Light, Recommended and Strong levels', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    for (const name of [/^Light/, /^Recommended/, /^Strong/]) {
      expect(screen.getByRole('radio', { name })).toBeTruthy()
    }

    fireEvent.click(screen.getByRole('radio', { name: /^Light/ }))
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ level: 'light' })
  })

  it('says so and keeps no output when the result would not be smaller', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    mockStartJob('failed', { code: 'not-smaller', args: { name: 'scan-contract.pdf' } })
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    expect(
      await screen.findByText(
        'scan-contract.pdf is already as small as it can be, so the original was kept.',
      ),
    ).toBeTruthy()
  })
})
