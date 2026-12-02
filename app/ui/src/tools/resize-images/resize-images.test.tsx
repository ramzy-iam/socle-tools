import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { addImages, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

function resizeButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: /^Resize \d+ images$/ }) as HTMLButtonElement
}

describe('IMG-03 resize images', () => {
  it('resizes by the longest side so that each photo keeps its proportions', async () => {
    openTool('images', 'resize-images')
    await addImages()

    expect(screen.getByRole('radio', { name: 'Longest side' }).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('Longest side') as HTMLInputElement).value).toBe('1920')

    const start = mockStartJob('done')
    fireEvent.click(resizeButton())

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).toolId).toBe('resize-images')
    expect(startInput(start).options).toEqual({
      mode: 'longest-side',
      value: 1920,
      do_not_enlarge: true,
      format: null,
      quality: 85,
    })
  })

  it('sends the engine name of each way to resize', async () => {
    openTool('images', 'resize-images')
    await addImages()

    for (const [label, engineMode] of [
      ['Width', 'width'],
      ['Height', 'height'],
      ['Percent', 'percentage'],
    ] as const) {
      fireEvent.click(screen.getByRole('radio', { name: label }))
      const start = mockStartJob('done')
      fireEvent.click(resizeButton())
      await waitFor(() => {
        expect(start).toHaveBeenCalled()
      })
      expect(startInput(start).options).toMatchObject({ mode: engineMode })
      vi.restoreAllMocks()
    }
  })

  it('leaves images already smaller than the target as they are by default', async () => {
    openTool('images', 'resize-images')
    await addImages()

    const toggle = screen.getByRole('switch', { name: 'Do not enlarge' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')

    fireEvent.click(toggle)
    const start = mockStartJob('done')
    fireEvent.click(resizeButton())

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ do_not_enlarge: false })
  })

  it('refuses a size the engine would reject', async () => {
    openTool('images', 'resize-images')
    await addImages()

    const field = screen.getByLabelText('Longest side')
    for (const bad of ['12.5', '0', '30001']) {
      fireEvent.change(field, { target: { value: bad } })
      expect(screen.getByText('Enter a whole number between 1 and 30000.')).toBeTruthy()
      expect(resizeButton().disabled).toBe(true)
    }
    fireEvent.change(field, { target: { value: '30000' } })
    expect(resizeButton().disabled).toBe(false)
  })

  it('leaves out HEIC and AVIF and says so on those files', async () => {
    vi.spyOn(api, 'pick_files').mockResolvedValue([
      '/home/you/Pictures/photo.heic',
      '/home/you/Pictures/scan.avif',
      '/home/you/Pictures/old.bmp',
      '/home/you/Pictures/scan.tiff',
      '/home/you/Pictures/beach.jpg',
    ])
    openTool('images', 'resize-images')
    fireEvent.click(await screen.findByRole('button', { name: 'Add images' }))
    await screen.findByText('photo.heic')

    expect(
      screen.getAllByText('Not supported yet. This format comes in a later version.'),
    ).toHaveLength(2)
    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Resize 3 images' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).files).toEqual([
      '/home/you/Pictures/old.bmp',
      '/home/you/Pictures/scan.tiff',
      '/home/you/Pictures/beach.jpg',
    ])
  })

  it('shows the message of the resize error code', async () => {
    openTool('images', 'resize-images')
    await addImages()

    mockStartJob('failed', { code: 'image-resize-failed', args: { name: 'beach.jpg' } })
    fireEvent.click(resizeButton())

    expect(
      await screen.findByText(
        'beach.jpg could not be resized. Try again, and report the problem if it keeps happening.',
      ),
    ).toBeTruthy()
  })
})
