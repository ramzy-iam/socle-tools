import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-03: extract the audio of a video', () => {
  it('offers MP3, M4A and WAV and starts the extraction with the chosen format', async () => {
    const startJob = mockStartJob()
    openTool('video', 'extract-audio')
    await screen.findByRole('heading', { name: 'Extract audio' })

    fireEvent.click(screen.getByRole('button', { name: 'Add files' }))
    expect(await screen.findByText('interview.mp4')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Format' })).toBeTruthy()
    for (const format of ['MP3', 'M4A', 'WAV']) {
      expect(screen.getByRole('radio', { name: format })).toBeTruthy()
    }
    expect(screen.getByRole('radio', { name: 'MP3' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('radio', { name: 'M4A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Extract audio' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('extract-audio')
    expect(input.files).toContain('/home/you/Videos/interview.mp4')
    expect(input.options).toEqual({ format: 'm4a' })
  })
})
