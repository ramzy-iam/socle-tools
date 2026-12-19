import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationOf } from '@/lib/catalog'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-01: convert a video to MP4, MOV, MKV, AVI or WEBM', () => {
  it('MEDIA-01 criterion 1: MP4 is the default and is sent with media_convert', async () => {
    expect(operationOf('convert-video')).toBe('media_convert')
    const startJob = mockStartJob('done')
    openTool('video', 'convert-video')
    await screen.findByRole('heading', { name: 'Convert video' })

    expect((screen.getByRole('button', { name: 'Convert video' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    expect(screen.getByRole('radio', { name: 'MP4' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Convert video' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('convert-video')
    expect(input.files).toContain('/home/you/Videos/clip.mov')
    expect(input.options).toEqual({ format: 'mp4' })
  })

  it('MEDIA-01 criterion 2: MP4, MOV, MKV, AVI and WEBM are offered and sent', async () => {
    const startJob = mockStartJob('done')
    openTool('video', 'convert-video')
    await screen.findByRole('heading', { name: 'Convert video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Convert to' })).toBeTruthy()
    const formats: [label: string, value: string][] = [
      ['MP4', 'mp4'],
      ['MOV', 'mov'],
      ['MKV', 'mkv'],
      ['WEBM', 'webm'],
      ['AVI', 'avi'],
    ]

    for (const [index, [label, value]] of formats.entries()) {
      if (index > 0) {
        fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
        await screen.findByText('clip.mov')
      }
      fireEvent.click(screen.getByRole('radio', { name: label }))
      fireEvent.click(screen.getByRole('button', { name: 'Convert video' }))

      await waitFor(() => {
        expect(startJob).toHaveBeenCalledTimes(index + 1)
      })
      expect(startInput(startJob).options).toEqual({ format: value })
    }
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
