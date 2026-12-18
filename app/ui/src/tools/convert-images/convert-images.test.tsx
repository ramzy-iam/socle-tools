import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addImages, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('IMG-01 convert images', () => {
  it('IMG-01 criterion 1: HEIC photos are converted to JPG with the chosen quality', async () => {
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
    expect(startInput(start).files.filter((path) => path.endsWith('.HEIC'))).toEqual([
      '/home/you/Pictures/IMG_4012.HEIC',
      '/home/you/Pictures/IMG_4013.HEIC',
      '/home/you/Pictures/IMG_4015.HEIC',
    ])
    expect(startInput(start).options).toMatchObject({ format: 'jpg', quality: 70 })
  })

  it('IMG-01 criterion 2: the background colour is offered for JPG and BMP and sent with the job', async () => {
    openTool('images', 'convert-images')
    await addImages()

    expect((screen.getByLabelText('Background') as HTMLInputElement).value).toBe('#ffffff')

    fireEvent.click(screen.getByRole('radio', { name: 'PNG' }))
    expect(screen.queryByLabelText('Background')).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'BMP' }))
    const background = screen.getByLabelText('Background')
    expect((background as HTMLInputElement).value).toBe('#ffffff')

    fireEvent.change(background, { target: { value: '#123456' } })
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ format: 'bmp', background: '#123456' })
  })

  it('IMG-01 criterion 3: Keep metadata is off by default and sent as keep_metadata', async () => {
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

  it('IMG-01 criterion 4: a file already in the chosen format is marked and not converted', async () => {
    openTool('images', 'convert-images')
    await addImages()

    // JPG is the default target; the JPG samples are already in that format and marked.
    expect(screen.getAllByText('Already in this format').length).toBeGreaterThan(0)

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Convert \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    const files = startInput(start).files
    expect(files).not.toContain('/home/you/Pictures/beach.jpg')
    expect(files).not.toContain('/home/you/Pictures/page-1.jpg')
    expect(files).toContain('/home/you/Pictures/IMG_4012.HEIC')
    expect(files).toContain('/home/you/Pictures/logo.png')
  })

  it('notes that WEBP is lossless instead of offering a quality for it', async () => {
    openTool('images', 'convert-images')
    await addImages()

    fireEvent.click(screen.getByRole('radio', { name: 'WEBP' }))
    expect(screen.queryByRole('slider', { name: /Quality/ })).toBeNull()
    expect(screen.getByText('WEBP is lossless in this version, so quality does not apply.')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'AVIF' }))
    expect(screen.getByRole('slider', { name: /Quality/ })).toBeTruthy()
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

    expect(await screen.findByText(/\d+%/)).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(await screen.findByText('Cancelled. Nothing was written.')).toBeTruthy()
  })
})
