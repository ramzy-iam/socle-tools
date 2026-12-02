import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-01: convert a video to MP4, MOV, MKV, AVI or WEBM', () => {
  it('offers the five containers and starts the conversion with the chosen one', async () => {
    const startJob = mockStartJob()
    openTool('video', 'convert-video')
    await screen.findByRole('heading', { name: 'Convert video' })

    expect((screen.getByRole('button', { name: 'Convert video' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Convert to' })).toBeTruthy()
    for (const format of ['MP4', 'MOV', 'MKV', 'WEBM', 'AVI']) {
      expect(screen.getByRole('radio', { name: format })).toBeTruthy()
    }
    expect(screen.getByRole('radio', { name: 'MP4' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('radio', { name: 'WEBM' }))
    fireEvent.click(screen.getByRole('button', { name: 'Convert video' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('convert-video')
    expect(input.files).toContain('/home/you/Videos/clip.mov')
    expect(input.options).toEqual({ format: 'webm' })
  })

  it('removes a file from the list before anything runs', async () => {
    openTool('video', 'convert-video')
    await screen.findByRole('heading', { name: 'Convert video' })
    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    for (const name of ['clip.mov', 'holiday-video.mov', 'interview.mp4']) {
      fireEvent.click(screen.getByRole('button', { name: `Remove ${name}` }))
    }

    expect(await screen.findByText('No video yet. Add one to start.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Convert video' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
