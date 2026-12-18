import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { addImages, dragRow, fileNames, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

const CREATE_PDF = /^Create a PDF from \d+ images$/

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-05 turn images into a PDF', () => {
  it('PDF-05 criterion 1: the photos are sent in the order shown, as one images_to_pdf job', async () => {
    openTool('pdf', 'images-pdf')
    await addImages()

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: CREATE_PDF }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(operationOf('images-pdf')).toBe('images_to_pdf')
    expect(start).toHaveBeenCalledTimes(1)
    expect(startInput(start).toolId).toBe('images-pdf')
    expect(startInput(start).files).toEqual([
      '/home/you/Pictures/IMG_4012.HEIC',
      '/home/you/Pictures/IMG_4013.HEIC',
      '/home/you/Pictures/IMG_4015.HEIC',
      '/home/you/Pictures/beach.jpg',
      '/home/you/Pictures/logo.png',
      '/home/you/Pictures/page-1.jpg',
      '/home/you/Pictures/page-2.jpg',
      '/home/you/Pictures/forest.avif',
    ])
  })

  it('PDF-05 criterion 2: the photos reorder with Move up and Move down', async () => {
    openTool('pdf', 'images-pdf')
    await addImages()
    expect(fileNames().slice(0, 3)).toEqual(['IMG_4012.HEIC', 'IMG_4013.HEIC', 'IMG_4015.HEIC'])

    dragRow(0, 2)
    expect(fileNames().slice(0, 3)).toEqual(['IMG_4013.HEIC', 'IMG_4015.HEIC', 'IMG_4012.HEIC'])

    const handle = screen.getByRole('button', { name: 'Move IMG_4013.HEIC' })
    fireEvent.keyDown(handle, { key: 'ArrowDown' })
    expect(fileNames().slice(0, 3)).toEqual(['IMG_4015.HEIC', 'IMG_4013.HEIC', 'IMG_4012.HEIC'])

    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    expect(fileNames().slice(0, 3)).toEqual(['IMG_4013.HEIC', 'IMG_4015.HEIC', 'IMG_4012.HEIC'])
  })

  it('PDF-05 criterion 3: A4, Letter and Fit image send their page size, with the margin except for Fit', async () => {
    openTool('pdf', 'images-pdf')
    await addImages()

    expect(screen.getByRole('radio', { name: 'A4' }).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('Margins') as HTMLInputElement).value).toBe('10')

    const start = mockStartJob('done')
    const create = (): HTMLButtonElement =>
      screen.getByRole('button', { name: CREATE_PDF }) as HTMLButtonElement

    fireEvent.click(create())
    await waitFor(() => {
      expect(startInput(start).options).toEqual({ page_size: 'a4', margin_mm: 10 })
    })

    // A start clears the list, so the images are added again for the next sizes.
    await addImages()
    fireEvent.click(screen.getByRole('radio', { name: 'Letter' }))
    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: '5' } })
    fireEvent.click(create())
    await waitFor(() => {
      expect(startInput(start).options).toEqual({ page_size: 'letter', margin_mm: 5 })
    })

    await addImages()
    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: '5.5' } })
    expect(screen.getByText('Enter a margin between 0 and 50 mm.')).toBeTruthy()
    expect(create().disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: '5' } })
    expect(create().disabled).toBe(false)

    fireEvent.click(screen.getByRole('radio', { name: 'Fit image' }))
    expect(screen.queryByLabelText('Margins')).toBeNull()
    fireEvent.click(create())
    await waitFor(() => {
      expect(startInput(start).options).toEqual({ page_size: 'fit' })
    })
  })
})
