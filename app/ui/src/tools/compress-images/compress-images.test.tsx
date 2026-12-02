import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { addImages, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('IMG-02 compress images', () => {
  it('starts the real job with the level, lossy_png and keep_metadata the engine expects', async () => {
    openTool('images', 'compress-images')
    await addImages()

    expect(screen.getByRole('radio', { name: /Recommended/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /Strong/ }).getAttribute('aria-checked')).toBe('false')

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Compress \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).toolId).toBe('compress-images')
    expect(startInput(start).options).toEqual({
      level: 'recommended',
      lossy_png: false,
      keep_metadata: false,
    })
  })

  it('sends the Strong level when it is chosen', async () => {
    openTool('images', 'compress-images')
    await addImages()

    fireEvent.click(screen.getByRole('radio', { name: /Strong/ }))
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Compress \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ level: 'strong' })
  })

  it('keeps PNG lossless unless lossy is chosen', async () => {
    openTool('images', 'compress-images')
    await addImages()

    const lossy = screen.getByRole('switch', { name: 'Allow lossy PNG' })
    expect(lossy.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(lossy)
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: /^Compress \d+ images$/ }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ lossy_png: true })
  })

  it('leaves out the pictures the engine cannot compress and says so on those files', async () => {
    vi.spyOn(api, 'pick_files').mockResolvedValue([
      '/home/you/Pictures/photo.heic',
      '/home/you/Pictures/scan.webp',
      '/home/you/Pictures/old.bmp',
      '/home/you/Pictures/beach.jpg',
      '/home/you/Pictures/logo.png',
    ])
    openTool('images', 'compress-images')
    fireEvent.click(await screen.findByRole('button', { name: 'Add images' }))
    await screen.findByText('photo.heic')

    expect(
      screen.getAllByText('Not supported yet. This format comes in a later version.'),
    ).toHaveLength(3)
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Compress 2 images' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).files).toEqual([
      '/home/you/Pictures/beach.jpg',
      '/home/you/Pictures/logo.png',
    ])
  })

  it('notes that the original was kept when the result would not be smaller', async () => {
    openTool('images', 'compress-images')
    await addImages()

    mockStartJob('failed', { code: 'not-smaller', args: { name: 'beach.jpg' } })
    fireEvent.click(screen.getByRole('button', { name: /^Compress \d+ images$/ }))

    expect(
      await screen.findByText('beach.jpg is already as small as it can be, so the original was kept.'),
    ).toBeTruthy()
  })

  it('shows the message of an image error code', async () => {
    openTool('images', 'compress-images')
    await addImages()

    mockStartJob('failed', { code: 'image-too-large', args: { name: 'beach.jpg' } })
    fireEvent.click(screen.getByRole('button', { name: /^Compress \d+ images$/ }))

    expect(
      await screen.findByText(
        'beach.jpg has too many pixels to be processed safely. Choose a smaller picture, then try again.',
      ),
    ).toBeTruthy()
  })
})
