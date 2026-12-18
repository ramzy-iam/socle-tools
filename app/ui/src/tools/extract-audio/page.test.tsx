import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-03: extract the audio of a video', () => {
  it('MEDIA-03 criterion 1: MP3 is the default and is sent with media_extract_audio', async () => {
    expect(operationOf('extract-audio')).toBe('media_extract_audio')
    const startJob = mockStartJob('done')
    openTool('video', 'extract-audio')
    await screen.findByRole('heading', { name: 'Extract audio' })

    expect((screen.getByRole('button', { name: 'Extract audio' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('interview.mp4')).toBeTruthy()

    expect(screen.getByRole('radio', { name: 'MP3' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Extract audio' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('extract-audio')
    expect(input.files).toContain('/home/you/Videos/interview.mp4')
    expect(input.options).toEqual({ format: 'mp3' })
  })

  it('MEDIA-03 criterion 2: M4A and WAV are offered and sent', async () => {
    const startJob = mockStartJob('done')
    openTool('video', 'extract-audio')
    await screen.findByRole('heading', { name: 'Extract audio' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('interview.mp4')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Format' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'MP3' })).toBeTruthy()
    const formats: [label: string, value: string][] = [
      ['M4A', 'm4a'],
      ['WAV', 'wav'],
    ]

    for (const [index, [label, value]] of formats.entries()) {
      if (index > 0) {
        fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
        await screen.findByText('interview.mp4')
      }
      fireEvent.click(screen.getByRole('radio', { name: label }))
      fireEvent.click(screen.getByRole('button', { name: 'Extract audio' }))

      await waitFor(() => {
        expect(startJob).toHaveBeenCalledTimes(index + 1)
      })
      expect(startInput(startJob).options).toEqual({ format: value })
    }
  })

  it('shows the no-audio-track message with the file name', async () => {
    openTool('video', 'extract-audio')
    await screen.findByRole('heading', { name: 'Extract audio' })
    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('interview.mp4')).toBeTruthy()

    mockStartJob('failed', { code: 'no-audio-track', args: { name: 'interview.mp4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Extract audio' }))

    expect(
      await screen.findByText(
        'interview.mp4 has no sound to extract. Choose a video that has an audio track.',
      ),
    ).toBeTruthy()
  })
})
