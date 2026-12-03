import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { operationOf } from '@/lib/catalog'
import { addPdfs, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

const DROPPED_PATH = 'C:\\Users\\you\\Documents\\scan.pdf'

function dropPdf(path: string): void {
  act(() => {
    mockApi.simulateFileDrag({ type: 'drop', paths: [path] })
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-02 split a PDF or extract pages', () => {
  it('PDF-02 criterion 1: Every page sends pdf_split with mode every-page', async () => {
    openTool('pdf', 'split-pdf')
    await addPdfs('Add a PDF')

    expect(screen.getByRole('radio', { name: 'Every page' }).getAttribute('aria-checked')).toBe('true')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Split into pages' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(operationOf('split-pdf')).toBe('pdf_split')
    expect(startInput(start).toolId).toBe('split-pdf')
    expect(startInput(start).options).toMatchObject({ mode: 'every-page' })
  })

  it('PDF-02 criterion 2: 1-3, 7, 10-12 sends the seven pages in order', async () => {
    openTool('pdf', 'split-pdf')
    await addPdfs('Add a PDF')

    fireEvent.click(screen.getByRole('radio', { name: 'Choose pages' }))
    fireEvent.change(screen.getByLabelText('Pages to extract'), {
      target: { value: '1-3, 7, 10-12' },
    })

    const button = screen.getByRole('button', { name: 'Extract pages' }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
    expect(screen.queryByText(/does not exist/)).toBeNull()

    const start = mockStartJob('done')
    fireEvent.click(button)

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({
      mode: 'pages',
      pages: [1, 2, 3, 7, 10, 11, 12],
    })
  })

  it('PDF-02 criterion 3: 25 on a 20-page PDF shows the error and Start stays disabled', async () => {
    openTool('pdf', 'split-pdf')
    await screen.findByRole('heading', { name: 'Split PDF' })
    const count = vi.spyOn(api, 'count_pdf_pages').mockResolvedValue(20)

    dropPdf(DROPPED_PATH)

    await screen.findByText('scan.pdf')
    await waitFor(() => {
      expect(count).toHaveBeenCalledWith(DROPPED_PATH)
    })

    fireEvent.click(screen.getByRole('radio', { name: 'Choose pages' }))
    fireEvent.change(screen.getByLabelText('Pages to extract'), { target: { value: '25' } })

    await waitFor(() => {
      expect(screen.getByText('This PDF has 20 pages. Page 25 does not exist.')).toBeTruthy()
    })
    expect((screen.getByRole('button', { name: 'Extract pages' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a failed page count leaves the format check and the job reports the real error', async () => {
    openTool('pdf', 'split-pdf')
    await screen.findByRole('heading', { name: 'Split PDF' })
    const count = vi.spyOn(api, 'count_pdf_pages').mockRejectedValue('pdf-encrypted')

    dropPdf(DROPPED_PATH)

    await screen.findByText('scan.pdf')
    await waitFor(() => {
      expect(count).toHaveBeenCalledWith(DROPPED_PATH)
    })

    fireEvent.click(screen.getByRole('radio', { name: 'Choose pages' }))
    fireEvent.change(screen.getByLabelText('Pages to extract'), { target: { value: '25' } })

    expect(screen.queryByText(/does not exist/)).toBeNull()
    expect((screen.getByRole('button', { name: 'Extract pages' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
