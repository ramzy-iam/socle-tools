import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addPdfs, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PDF-04 turn PDF pages into images', () => {
  it('makes one PNG per page at 150 dpi', async () => {
    openTool('pdf', 'pdf-images')
    await addPdfs('Add a PDF')

    expect(screen.getByRole('radio', { name: 'PNG' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: '150 dpi' }).getAttribute('aria-checked')).toBe('true')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Make 20 images' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ format: 'png', dpi: 150, quality: null })
  })

  it('offers PNG, JPG and WEBP, and uses the chosen quality for JPG', async () => {
    openTool('pdf', 'pdf-images')
    await addPdfs('Add a PDF')

    expect(screen.queryByRole('radio', { name: 'AVIF' })).toBeNull()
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
