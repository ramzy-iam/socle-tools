import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addPdfs, dragRow, fileNames, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-01 merge PDFs', () => {
  it('merges the PDFs in the order they are dragged into', async () => {
    openTool('pdf', 'merge-pdf')
    await addPdfs()
    expect(fileNames()).toEqual(['report-2026.pdf', 'scan-contract.pdf', 'annex.pdf'])

    dragRow(0, 2)
    expect(fileNames()).toEqual(['scan-contract.pdf', 'annex.pdf', 'report-2026.pdf'])

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Merge 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).files).toEqual([
      '/home/you/Documents/scan-contract.pdf',
      '/home/you/Documents/annex.pdf',
      '/home/you/Documents/report-2026.pdf',
    ])
  })

  it('adds a bookmark named after each file by default', async () => {
    openTool('pdf', 'merge-pdf')
    await addPdfs()

    expect(screen.getByRole('switch', { name: 'Add a bookmark per file' }).getAttribute('aria-checked')).toBe(
      'true',
    )

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Merge 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ bookmarks: true })
  })

  it('explains that a protected PDF must be unlocked first', async () => {
    openTool('pdf', 'merge-pdf')
    await addPdfs()

    mockStartJob('failed', { code: 'pdf-encrypted', args: { name: 'scan-contract.pdf' } })
    fireEvent.click(screen.getByRole('button', { name: 'Merge 3 PDFs' }))

    expect(
      await screen.findByText(
        'scan-contract.pdf is protected by a password. Remove the password first, then try again.',
      ),
    ).toBeTruthy()
  })
})
