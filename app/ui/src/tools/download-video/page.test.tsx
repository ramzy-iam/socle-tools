import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

const LINK = 'https://www.youtube.com/watch?v=8hP9D6kZseM'
const THUMBNAIL = 'data:image/jpeg;base64,AAAA'

afterEach(() => {
  vi.restoreAllMocks()
})

function submitLink(link: string): void {
  const input = screen.getByRole('textbox', { name: 'Video link' })
  fireEvent.change(input, { target: { value: link } })
  fireEvent.submit(input.closest('form') as HTMLFormElement)
}

async function openDownload() {
  const rendered = openTool('video', 'download-video')
  await screen.findByRole('heading', { name: 'Download video' })
  return rendered
}

describe('criterion DL-01: download a video from a link', () => {
  it('DL-01 criterion 1: a supported link shows title, duration and thumbnail, then Download starts media_download with best-1080', async () => {
    const startJob = mockStartJob()
    vi.spyOn(api, 'analyze_link').mockResolvedValue({
      ok: true,
      info: {
        url: LINK,
        title: 'How to build a stone wall that lasts',
        site: 'YouTube',
        durationSeconds: 222,
        thumbnail: THUMBNAIL,
        hasVideo: true,
        qualities: [
          { id: '2160', height: 2160, format: 'MP4', sizeBytes: 1_900_000_000 },
          { id: '1080', height: 1080, format: 'MP4', sizeBytes: 310_000_000 },
          { id: '720', height: 720, format: 'MP4', sizeBytes: 150_000_000 },
          { id: 'audio-only', height: null, format: 'MP3', sizeBytes: 5_000_000 },
        ],
      },
    })
    const { container } = await openDownload()

    submitLink(LINK)

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(container.querySelector(`img[src="${THUMBNAIL}"]`)).toBeTruthy()
    expect(screen.getByText('YouTube · 3 min 42 s · up to Full HD')).toBeTruthy()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(['1080', 'audio-only'])
    expect((radios[0] as HTMLInputElement).checked).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('download-video')
    expect(input.files).toEqual([LINK])
    expect(input.options).toEqual({ quality: 'best-1080' })
  })

  it('DL-01 criterion 2: the reminder shows on the first download only and is saved', async () => {
    await openDownload()
    submitLink(LINK)

    expect(await screen.findByText('Respect the platform and the creator')).toBeTruthy()
    expect(screen.getByText('Download only what you have the right to keep. Shown once.')).toBeTruthy()
    await waitFor(async () => {
      expect((await api.get_settings()).downloadReminderSeen).toBe(true)
    })

    submitLink('https://vimeo.com/123456')

    await waitFor(() => {
      expect(screen.queryByText('Respect the platform and the creator')).toBeNull()
    })
  })

  it('DL-01 criterion 4: an unsupported or private link shows a plain message', async () => {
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

  it('shows the message of a network failure and of any other download failure', async () => {
    const analyze = vi.spyOn(api, 'analyze_link')
    await openDownload()

    analyze.mockResolvedValueOnce({ ok: false, error: { code: 'network-error', args: {} } })
    submitLink(LINK)
    expect(
      await screen.findByText(
        'The download stopped because the connection was lost. Check your connection, then try again.',
      ),
    ).toBeTruthy()

    analyze.mockResolvedValueOnce({ ok: false, error: { code: 'download-failed', args: {} } })
    submitLink('https://vimeo.com/123456')
    expect(
      await screen.findByText('The video could not be downloaded. Check the link, then try again.'),
    ).toBeTruthy()
  })
})

describe('criterion DL-04: download the audio only', () => {
  it('DL-04 criterion 1: Audio only sends audio-only and the button reads Download audio with its size', async () => {
    const startJob = mockStartJob()
    vi.spyOn(api, 'analyze_link').mockResolvedValue({
      ok: true,
      info: {
        url: LINK,
        title: 'How to build a stone wall that lasts',
        site: 'YouTube',
        durationSeconds: 222,
        thumbnail: THUMBNAIL,
        hasVideo: true,
        qualities: [
          { id: '1080', height: 1080, format: 'MP4', sizeBytes: 310_000_000 },
          { id: 'audio-only', height: null, format: 'MP3', sizeBytes: 5_000_000 },
        ],
      },
    })
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    const audio = screen.getByRole('radio', { name: /^Audio only/ }) as HTMLInputElement
    fireEvent.click(audio)
    expect(audio.checked).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Download audio · 5 MB' }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.files).toEqual([LINK])
    expect(input.options).toEqual({ quality: 'audio-only' })
  })

  it('DL-04 criterion 2: a link without video offers only Audio only, selected', async () => {
    vi.spyOn(api, 'analyze_link').mockResolvedValue({
      ok: true,
      info: {
        url: LINK,
        title: 'A podcast episode',
        site: 'YouTube',
        durationSeconds: 222,
        thumbnail: THUMBNAIL,
        hasVideo: false,
        qualities: [{ id: 'audio-only', height: null, format: 'MP3', sizeBytes: 5_000_000 }],
      },
    })
    await openDownload()
    submitLink(LINK)

    expect(await screen.findByText('A podcast episode')).toBeTruthy()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(1)
    expect((radios[0] as HTMLInputElement).value).toBe('audio-only')
    expect((radios[0] as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Download audio · 5 MB' })).toBeTruthy()
  })
})
