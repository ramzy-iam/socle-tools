import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-06: convert audio between MP3, WAV, FLAC, AAC, OGG and M4A', () => {
  it('MEDIA-06 criterion 1: MP3 is the default and is sent with audio_convert', async () => {
    expect(operationOf('convert-audio')).toBe('audio_convert')
    const startJob = mockStartJob('done')
    openTool('video', 'convert-audio')
    await screen.findByRole('heading', { name: 'Convert audio' })

    expect((screen.getByRole('button', { name: 'Convert audio' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Add audio files' }))
    expect(await screen.findByText('episode.mp3')).toBeTruthy()

    expect(screen.getByRole('radio', { name: 'MP3' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Convert audio' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('convert-audio')
    expect(input.files).toContain('/home/you/Music/song.wav')
    expect(input.options).toEqual({ format: 'mp3' })
  })

  it('MEDIA-06 criterion 2: all six formats are offered and sent', async () => {
    const startJob = mockStartJob('done')
    openTool('video', 'convert-audio')
    await screen.findByRole('heading', { name: 'Convert audio' })

    fireEvent.click(screen.getByRole('button', { name: 'Add audio files' }))
    expect(await screen.findByText('episode.mp3')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Format' })).toBeTruthy()
    const formats: [label: string, value: string][] = [
      ['MP3', 'mp3'],
      ['WAV', 'wav'],
      ['FLAC', 'flac'],
      ['AAC', 'aac'],
      ['OGG', 'ogg'],
      ['M4A', 'm4a'],
    ]

    for (const [index, [label, value]] of formats.entries()) {
      if (index > 0) {
        fireEvent.click(screen.getByRole('button', { name: 'Add audio files' }))
        await screen.findByText('episode.mp3')
      }
      fireEvent.click(screen.getByRole('radio', { name: label }))
      fireEvent.click(screen.getByRole('button', { name: 'Convert audio' }))

      await waitFor(() => {
        expect(startJob).toHaveBeenCalledTimes(index + 1)
      })
      expect(startInput(startJob).options).toEqual({ format: value })
    }
  })

  it('MEDIA-06 criterion 4: a file already in the chosen format is marked and not converted', async () => {
    const startJob = mockStartJob('done')
    openTool('video', 'convert-audio')
    await screen.findByRole('heading', { name: 'Convert audio' })

    fireEvent.click(screen.getByRole('button', { name: 'Add audio files' }))
    expect(await screen.findByText('episode.mp3')).toBeTruthy()
    expect(screen.getByText('Already in this format')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Convert audio' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.files).not.toContain('/home/you/Videos/episode.mp3')
    expect(input.files).toContain('/home/you/Music/song.wav')
  })

  it('MEDIA-06 criterion 5: a lossless target with a lossy file shows the note', async () => {
    openTool('video', 'convert-audio')
    await screen.findByRole('heading', { name: 'Convert audio' })

    fireEvent.click(screen.getByRole('button', { name: 'Add audio files' }))
    expect(await screen.findByText('episode.mp3')).toBeTruthy()

    // MP3 target: no note.
    expect(screen.queryByText(/keeps the sound as it is/)).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'FLAC' }))
    expect(
      screen.getByText('A lossless format keeps the sound as it is and cannot restore what was lost.'),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'WAV' }))
    expect(
      screen.getByText('A lossless format keeps the sound as it is and cannot restore what was lost.'),
    ).toBeTruthy()
  })
})
