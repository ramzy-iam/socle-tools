import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-02: compress a video with a preset', () => {
  it('MEDIA-02 criterion 1: Discord is sent with video_compress', async () => {
    expect(operationOf('compress-video')).toBe('video_compress')
    const startJob = mockStartJob('done')
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Preset' })).toBeTruthy()
    expect(screen.getByText('10 MB or less')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^Discord/ }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Compress video' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('compress-video')
    expect(input.files).toEqual(['/home/you/Videos/clip.mov'])
    expect(input.options).toEqual({ preset: 'discord' })
  })

  it('MEDIA-02 criterion 1: WhatsApp, Email and Smaller are offered and sent', async () => {
    const startJob = mockStartJob('done')
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    const presets: [label: string, value: string][] = [
      ['WhatsApp', 'whatsapp'],
      ['Email', 'email'],
      ['Smaller', 'smaller'],
    ]

    for (const [index, [label, value]] of presets.entries()) {
      fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${label}`) }))
      fireEvent.click(screen.getByRole('button', { name: 'Compress video' }))

      await waitFor(() => {
        expect(startJob).toHaveBeenCalledTimes(index + 1)
      })
      expect(startInput(startJob).options).toEqual({ preset: value })
    }
  })

  it('MEDIA-02 criterion 3: a video too long for the preset shows a warning that suggests trimming', async () => {
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    mockStartJob('failed', { code: 'video-too-long-for-preset', args: { name: 'clip.mov' } })
    fireEvent.click(screen.getByRole('button', { name: 'Compress video' }))

    expect(
      await screen.findByText(
        'clip.mov is too long to reach this size at watchable quality. Trim it first, or choose Smaller.',
      ),
    ).toBeTruthy()
  })
})
