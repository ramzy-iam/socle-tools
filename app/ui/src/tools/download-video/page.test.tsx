import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

const LINK = 'https://www.youtube.com/watch?v=8hP9D6kZseM'

afterEach(() => {
  vi.restoreAllMocks()
})

function submitLink(link: string): void {
  const input = screen.getByRole('textbox', { name: 'Video link' })
  fireEvent.change(input, { target: { value: link } })
  fireEvent.submit(input.closest('form') as HTMLFormElement)
}

async function openDownload(): Promise<void> {
  openTool('download', 'download-video')
  await screen.findByRole('heading', { name: 'Download video' })
}

describe('criterion DL-01: download a video from a link', () => {
  it('shows the title, the duration and the qualities of a supported link, and downloads Full HD by default', async () => {
    const startJob = mockStartJob()
    await openDownload()

    submitLink(LINK)

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(screen.getByText('YouTube · 3 min 42 s · up to 4K')).toBeTruthy()
    expect((screen.getByRole('radio', { name: /^Full HD/ }) as HTMLInputElement).checked).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('download-video')
    expect(input.files).toEqual([LINK])
    expect(input.options).toEqual({ quality: '1080' })
  })

  it('reminds the user to respect the platform and copyright before downloading', async () => {
    await openDownload()
    submitLink(LINK)

    expect(await screen.findByText('Respect the platform and the creator')).toBeTruthy()
    expect(screen.getByText('Download only what you have the right to keep. Shown once.')).toBeTruthy()
  })

  it('explains plainly when a link cannot be downloaded, or when the video is private', async () => {
    await openDownload()

    submitLink('https://example.com/watch?v=8hP9D6kZseM')
    expect(
      await screen.findByText(
        'This link cannot be downloaded. Copy the address of the video page and try again.',
      ),
    ).toBeTruthy()

    submitLink('https://www.youtube.com/watch?v=private')
    expect(
      await screen.findByText(
        'This video is private or no longer available. Check that it opens in your browser.',
      ),
    ).toBeTruthy()
  })
})

describe('criterion DL-04: download the audio only', () => {
  it('saves the sound as a 192 kbps MP3 and reads "Download audio" with its size', async () => {
    const startJob = mockStartJob()
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    fireEvent.click(screen.getByRole('radio', { name: /^Audio only/ }))

    fireEvent.click(screen.getByRole('button', { name: 'Download audio · 5 MB' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.files).toEqual([LINK])
    expect(input.options).toEqual({ quality: 'audio' })
  })

  it('offers Audio only as the single, selected choice for a link without video', async () => {
    await openDownload()

    submitLink('https://www.youtube.com/watch?v=audio-only')

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(1)
    expect((radios[0] as HTMLInputElement).value).toBe('audio')
    expect((radios[0] as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('YouTube · 3 min 42 s · audio only')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Download audio · 5 MB' })).toBeTruthy()
  })
})

describe('criterion DL-05: choose quality and format', () => {
  it('lists each offered resolution from the highest to the lowest, with names, formats, estimated sizes, Recommended and Smallest video, then Audio only', async () => {
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')

    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('value'))).toEqual([
      '2160',
      '1440',
      '1080',
      '720',
      '480',
      'audio',
    ])
    expect(screen.getByText('2160p · MP4')).toBeTruthy()
    expect(screen.getByText('1.9 GB')).toBeTruthy()
    expect(screen.getByText('72 MB')).toBeTruthy()
    expect(screen.getByText('Recommended')).toBeTruthy()
    expect(screen.getByText('Smallest video')).toBeTruthy()
    expect(screen.getByText('MP3 · 192 kbps')).toBeTruthy()
    expect(
      screen.getByText('Sizes are estimates. Only the qualities this video offers are listed.'),
    ).toBeTruthy()
  })

  it('shows the chosen quality and its size on the download button', async () => {
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')

    fireEvent.click(screen.getByRole('radio', { name: /^4K/ }))

    expect(screen.getByRole('button', { name: 'Download 4K · 1.9 GB' })).toBeTruthy()
  })

  it('hides the qualities the video does not offer', async () => {
    vi.spyOn(api, 'analyze_link').mockResolvedValue({
      ok: true,
      info: {
        url: LINK,
        title: 'A short clip',
        site: 'Vimeo',
        durationSeconds: 60,
        thumbnail: null,
        qualities: [
          { id: '720', height: 720, format: 'MP4', sizeBytes: 150_000_000 },
          { id: '480', height: 480, format: 'MP4', sizeBytes: 72_000_000 },
          { id: 'audio', height: null, format: 'MP3', sizeBytes: 1_000_000 },
        ],
      },
    })
    await openDownload()

    submitLink('https://vimeo.com/123456')

    expect(await screen.findByText('A short clip')).toBeTruthy()
    expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual([
      '720',
      '480',
      'audio',
    ])
    expect(screen.queryByRole('radio', { name: /^4K/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Download HD · 150 MB' })).toBeTruthy()
  })
})
