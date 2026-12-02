import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('criterion MEDIA-02: compress a video with a preset', () => {
  it('offers WhatsApp, Discord, Email and Smaller, selects Discord by default and sends the preset', async () => {
    const startJob = mockStartJob()
    openTool('video', 'compress-video')
    await screen.findByRole('heading', { name: 'Compress video' })

    fireEvent.click(screen.getByRole('button', { name: 'Add videos' }))
    expect(await screen.findByText('clip.mov')).toBeTruthy()

    expect(screen.getByRole('radiogroup', { name: 'Preset' })).toBeTruthy()
    for (const name of ['WhatsApp', 'Discord', 'Email', 'Smaller']) {
      expect(screen.getByRole('radio', { name: new RegExp(`^${name}`) })).toBeTruthy()
    }
    expect(screen.getByText('10 MB or less')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^Discord/ }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('radio', { name: /^Email/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Compress video' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('compress-video')
    expect(input.files).toEqual(['/home/you/Videos/clip.mov'])
    expect(input.options).toEqual({ preset: 'email' })
  })
})
