import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addImages, dragRow, fileNames, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-05 turn images into a PDF', () => {
  it('makes one PDF page per photo, in the order I choose', async () => {
    openTool('pdf', 'images-pdf')
    await addImages()
    expect(fileNames()[0]).toBe('IMG_4012.HEIC')

    dragRow(0, 2)
    expect(fileNames()[0]).toBe('IMG_4013.HEIC')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Create a PDF from \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).files[0]).toBe('/home/you/Pictures/IMG_4013.HEIC')
    expect(startInput(start).files[1]).toBe('/home/you/Pictures/IMG_4015.HEIC')
  })

  it('uses the chosen page size and margins', async () => {
    openTool('pdf', 'images-pdf')
    await addImages()

    expect(screen.getByRole('radio', { name: 'A4' }).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('Margins') as HTMLInputElement).value).toBe('10')

    fireEvent.click(screen.getByRole('radio', { name: 'Letter' }))
    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: '5' } })

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Create a PDF from \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ pageSize: 'letter', marginMm: 5 })

    fireEvent.click(screen.getByRole('radio', { name: 'Fit image' }))
    expect(screen.queryByLabelText('Margins')).toBeNull()
  })
})
