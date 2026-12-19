import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { addPdfs, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-04 turn PDF pages into images', () => {
  it('PDF-04 criterion 1: PNG at 150 dpi sends pdf_to_images with those options', async () => {
    openTool('pdf', 'pdf-images')
    await addPdfs('Add a PDF')

    expect(screen.getByRole('radio', { name: 'PNG' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: '150 dpi' }).getAttribute('aria-checked')).toBe('true')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Make 20 images' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(operationOf('pdf-images')).toBe('pdf_to_images')
    expect(startInput(start).toolId).toBe('pdf-images')
    expect(startInput(start).options).toMatchObject({ format: 'png', dpi: 150 })
  })

  it('PDF-04 criterion 2: JPG sends the chosen quality, and PNG, JPG and WEBP are offered', async () => {
    openTool('pdf', 'pdf-images')
    await addPdfs('Add a PDF')

    for (const format of ['PNG', 'JPG', 'WEBP']) {
      expect(screen.getByRole('radio', { name: format })).toBeTruthy()
    }
    expect(screen.queryByRole('slider', { name: /Quality/ })).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'JPG' }))
    const quality = screen.getByRole('slider', { name: /Quality/ })
    expect((quality as HTMLInputElement).value).toBe('85')
    fireEvent.change(quality, { target: { value: '70' } })

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Make 20 images' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ format: 'jpg', quality: 70 })
  })
})
