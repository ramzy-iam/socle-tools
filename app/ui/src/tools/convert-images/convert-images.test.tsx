import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { addImages, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('IMG-01 convert images', () => {
  it('starts the real job with the format, quality, background and keep_metadata the engine expects', async () => {
    openTool('images', 'convert-images')
    await addImages()

    for (const name of ['JPG', 'PNG', 'WEBP', 'AVIF', 'TIFF', 'BMP']) {
      expect(screen.getByRole('radio', { name })).toBeTruthy()
    }
    expect(screen.queryByRole('radio', { name: 'HEIC' })).toBeNull()
    const quality = screen.getByRole('slider', { name: /Quality/ })
    expect((quality as HTMLInputElement).value).toBe('85')

    fireEvent.change(quality, { target: { value: '70' } })
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).toolId).toBe('convert-images')
    expect(startInput(start).options).toEqual({
      format: 'jpg',
      quality: 70,
      background: '#ffffff',
      keep_metadata: false,
    })
  })

  it('hides HEIC and AVIF from the accepted inputs and says so on those files', async () => {
    vi.spyOn(api, 'pick_files').mockResolvedValue([
      '/home/you/Pictures/photo.heic',
      '/home/you/Pictures/scan.avif',
      '/home/you/Pictures/beach.jpg',
    ])
    openTool('images', 'convert-images')
    fireEvent.click(await screen.findByRole('button', { name: 'Add images' }))
    await screen.findByText('photo.heic')

    expect(
      screen.getAllByText('Not supported yet. This format comes in a later version.'),
    ).toHaveLength(2)
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Convert 1 image' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).files).toEqual(['/home/you/Pictures/beach.jpg'])
  })

  it('turns the transparent area white, or the colour chosen, when converting a PNG to JPG', async () => {
    openTool('images', 'convert-images')
    await addImages()

    const background = screen.getByLabelText('Background')
    expect((background as HTMLInputElement).value).toBe('#ffffff')

    fireEvent.change(background, { target: { value: '#123456' } })
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ background: '#123456' })
  })

  it('notes that WEBP is lossless instead of offering a quality for it', async () => {
    openTool('images', 'convert-images')
    await addImages()

    fireEvent.click(screen.getByRole('radio', { name: 'WEBP' }))
    expect(screen.queryByRole('slider', { name: /Quality/ })).toBeNull()
    expect(
      screen.getByText('WEBP is lossless in this version, so quality does not apply.'),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'AVIF' }))
    expect(screen.getByRole('slider', { name: /Quality/ })).toBeTruthy()
  })

  it('keeps the date taken and removes the GPS position unless metadata is kept', async () => {
    openTool('images', 'convert-images')
    await addImages()

    const keep = screen.getByRole('switch', { name: 'Keep metadata' })
    expect(keep.getAttribute('aria-checked')).toBe('false')
    expect(
      screen.getByText(
        'Off keeps the date taken and removes the GPS position. On keeps all the details the picture carries, GPS included.',
      ),
    ).toBeTruthy()

    fireEvent.click(keep)
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ keep_metadata: true })
  })

  it('shows the message of an image error code', async () => {
    openTool('images', 'convert-images')
    await addImages()

    mockStartJob('failed', { code: 'image-format-unsupported', args: { name: 'photo.heic' } })
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    expect(
      await screen.findByText(
        'photo.heic is in a picture format this tool cannot work on yet. It comes in a later version.',
      ),
    ).toBeTruthy()
  })

  it('shows the job running with its progress, and cancels it', async () => {
    openTool('images', 'convert-images')
    await addImages()

    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    expect(await screen.findByText(/\d+ %/)).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(await screen.findByText('Cancelled. Nothing was written.')).toBeTruthy()
  })
})
