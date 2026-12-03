import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { addPdfs, dragRow, fileNames, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-01 merge PDFs', () => {
  it('PDF-01 criterion 1: the files are merged in the order shown after reordering', async () => {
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
    expect(operationOf('merge-pdf')).toBe('pdf_merge')
    expect(startInput(start).toolId).toBe('merge-pdf')
    expect(startInput(start).files).toEqual([
      '/home/you/Documents/scan-contract.pdf',
      '/home/you/Documents/annex.pdf',
      '/home/you/Documents/report-2026.pdf',
    ])
  })

  it('PDF-01 criterion 3: bookmarks are on by default and sent with the job', async () => {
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

  it('PDF-01 criterion 4: a protected PDF stops the merge and the queue says to unlock it first', async () => {
    const { router } = openTool('pdf', 'merge-pdf')
    await addPdfs()

    mockStartJob('failed', { code: 'pdf-encrypted', args: { name: 'scan-contract.pdf' } })
    fireEvent.click(screen.getByRole('button', { name: 'Merge 3 PDFs' }))

    await act(async () => {
      await router.navigate({ to: '/queue' })
    })
    await screen.findByRole('heading', { name: 'Queue' })
    expect(
      screen.getByText(/scan-contract.pdf is protected by a password. Remove the password first/),
    ).toBeTruthy()
  })
})
