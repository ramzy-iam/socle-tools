import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-02: compress a video by intention', () => {
  it('MEDIA-02 criterion 1: the four presets are offered and For a message is the default', async () => {
    expect(operationOf('compress-video')).toBe('video_compress')
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    expect(screen.getByRole('radiogroup', { name: 'Preset' })).toBeTruthy()
    for (const label of ['For a message', 'For an email', 'Target size', 'Lighter, same resolution']) {
      expect(screen.getByRole('radio', { name: new RegExp(`^${label}`) })).toBeTruthy()
    }
    expect(screen.getByRole('radio', { name: /^For a message/ }).getAttribute('aria-checked')).toBe('true')
  })

  it('MEDIA-02 criterion 3: Target size shows the MB field and sends the typed size', async () => {
    const startJob = mockStartJob('done')
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    expect(screen.queryByLabelText('Size in MB')).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: /^Target size/ }))
    const sizeField = screen.getByLabelText('Size in MB') as HTMLInputElement
    expect(sizeField.value).toBe('10')
    fireEvent.change(sizeField, { target: { value: '25' } })

    fireEvent.click(screen.getByRole('button', { name: 'Compress video' }))
    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    expect(startInput(startJob).options).toEqual({ preset: 'size', size_mb: 25 })
  })

  it('MEDIA-02 criterion 3: an out-of-range size disables the button', async () => {
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: /^Target size/ }))
    const button = screen.getByRole('button', { name: 'Compress video' }) as HTMLButtonElement
    const sizeField = screen.getByLabelText('Size in MB') as HTMLInputElement

    expect(button.disabled).toBe(false)
    fireEvent.change(sizeField, { target: { value: '4001' } })
    expect(button.disabled).toBe(true)
    fireEvent.change(sizeField, { target: { value: '0' } })
    expect(button.disabled).toBe(true)
    fireEvent.change(sizeField, { target: { value: '25' } })
    expect(button.disabled).toBe(false)
  })

  it('MEDIA-02 criterion 4: a video too long for an email suggests trimming or Lighter, same resolution', async () => {
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: /^For an email/ }))
    mockStartJob('failed', { code: 'video-too-long-for-preset', args: { name: 'clip.mov' } })
    fireEvent.click(screen.getByRole('button', { name: 'Compress video' }))

    expect(
      await screen.findByText(
        'clip.mov is too long to reach this size at watchable quality. Trim it first, or choose Lighter, same resolution.',
      ),
    ).toBeTruthy()
  })
})
