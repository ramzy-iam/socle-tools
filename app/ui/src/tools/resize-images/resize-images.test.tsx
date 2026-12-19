import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addImages, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

function resizeButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: /^Resize \d+ images$/ }) as HTMLButtonElement
}

describe('IMG-03 resize images', () => {
  it('IMG-03 criterion 1: Longest side 1920 is sent for photos of any orientation', async () => {
    openTool('images', 'resize-images')
    await addImages()

    expect(screen.getByRole('radio', { name: 'Longest side' }).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('Longest side') as HTMLInputElement).value).toBe('1920')

    const start = mockStartJob('done')
    fireEvent.click(resizeButton())

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    const input = startInput(start)
    expect(input.toolId).toBe('resize-images')
    expect(input.options).toEqual({
      mode: 'longest-side',
      value: 1920,
      do_not_enlarge: true,
      format: null,
      quality: 85,
    })
    expect(input.files).toEqual(
      expect.arrayContaining([
        '/home/you/Pictures/IMG_4012.HEIC',
        '/home/you/Pictures/IMG_4015.HEIC',
        '/home/you/Pictures/forest.avif',
      ]),
    )
  })

  it('sends the engine name of each way to resize', async () => {
    openTool('images', 'resize-images')
    await addImages()

    for (const [index, [label, engineMode]] of (
      [
        ['Width', 'width'],
        ['Height', 'height'],
        ['Percent', 'percentage'],
      ] as const
    ).entries()) {
      if (index > 0) {
        await addImages()
      }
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

  it('IMG-03 criterion 2: Do not enlarge is on by default and sent with the job', async () => {
    openTool('images', 'resize-images')
    await addImages()

    const toggle = screen.getByRole('switch', { name: 'Do not enlarge' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')

    const start = mockStartJob('done')
    fireEvent.click(resizeButton())

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).options).toMatchObject({ do_not_enlarge: true })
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
