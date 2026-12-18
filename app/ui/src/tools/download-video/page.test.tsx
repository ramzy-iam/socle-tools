import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type DownloadQuality, type JsRuntimeStatus } from '@/lib/api/api'
import { useJobsStore } from '@/lib/stores/jobs'
import { useSettingsStore } from '@/lib/stores/settings'
import { mockStartJob, openTool, startInput } from '@/test/tool-helpers'

const LINK = 'https://www.youtube.com/watch?v=8hP9D6kZseM'
const THUMBNAIL = 'data:image/jpeg;base64,AAAA'

const ALL_QUALITIES: DownloadQuality[] = [
  { id: '2160', height: 2160, format: 'mp4', sizeBytes: 1_900_000_000 },
  { id: '1440', height: 1440, format: 'mp4', sizeBytes: 880_000_000 },
  { id: '1080', height: 1080, format: 'mp4', sizeBytes: 310_000_000 },
  { id: '720', height: 720, format: 'mp4', sizeBytes: 150_000_000 },
  { id: '480', height: 480, format: 'mp4', sizeBytes: 72_000_000 },
  { id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 },
]

afterEach(() => {
  vi.restoreAllMocks()
})

function mockAnalysis(qualities: DownloadQuality[], title = 'How to build a stone wall that lasts'): void {
  vi.spyOn(api, 'analyze_link').mockResolvedValue({
    ok: true,
    info: {
      url: LINK,
      title,
      site: 'YouTube',
      durationSeconds: 222,
      thumbnail: THUMBNAIL,
      hasVideo: qualities.some((quality) => quality.height !== null),
      qualities,
    },
  })
}

function submitLink(link: string): void {
  const input = screen.getByRole('textbox', { name: 'Link' })
  fireEvent.change(input, { target: { value: link } })
  fireEvent.submit(input.closest('form') as HTMLFormElement)
}

async function openDownload() {
  const rendered = openTool('video', 'download-video')
  await screen.findByRole('heading', { name: 'Download media' })
  return rendered
}

/** The quality rows, without the Video and Audio buttons, which are radios too. */
function qualityRadios(): HTMLInputElement[] {
  return screen
    .getAllByRole('radio')
    .filter((entry): entry is HTMLInputElement => entry instanceof HTMLInputElement)
}

function chooseAudio(): void {
  fireEvent.click(screen.getByRole('radio', { name: 'Audio' }))
}

function radio(value: string): HTMLInputElement {
  return screen
    .getAllByRole('radio')
    .find((entry) => (entry as HTMLInputElement).value === value) as HTMLInputElement
}

describe('criterion DL-01: download a video from a link', () => {
  it('DL-01 criterion 1: a supported link shows title, duration and thumbnail, then Download starts media_download with the recommended height', async () => {
    const startJob = mockStartJob()
    mockAnalysis(ALL_QUALITIES)
    const { container } = await openDownload()

    submitLink(LINK)

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(container.querySelector(`img[src="${THUMBNAIL}"]`)).toBeTruthy()
    expect(screen.getByText('YouTube · 3 min 42 s · up to 4K')).toBeTruthy()
    const radios = qualityRadios()
    expect(radios.map((entry) => (entry as HTMLInputElement).value)).toEqual([
      '2160',
      '1440',
      '1080',
      '720',
      '480',
    ])
    expect((radios[2] as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('radio', { name: 'Video' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    const input = startInput(startJob)
    expect(input.toolId).toBe('download-video')
    expect(input.files).toEqual([LINK])
    expect(input.options).toEqual({ quality: '1080' })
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

  it('DL-01 criterion: a site that refuses the video shows the plain message', async () => {
    const analyze = vi.spyOn(api, 'analyze_link')
    await openDownload()

    analyze.mockResolvedValueOnce({ ok: false, error: { code: 'download-refused', args: {} } })
    submitLink(LINK)
    expect(
      await screen.findByText(
        'The site refused to send this video for now. Wait a little and try again, or choose another quality.',
      ),
    ).toBeTruthy()
  })
})

describe('criterion DL-09: keep Downloads clean and show honest progress', () => {
  it('shows the speed and time left under the bar, then Finishing…', async () => {
    mockAnalysis(ALL_QUALITIES)
    vi.spyOn(api, 'start_job').mockResolvedValue({
      id: 'dl',
      toolId: 'download-video',
      state: 'running',
      origin: 'user',
      skipped: 0,
      createdAt: new Date().toISOString(),
      error: null,
      items: [
        {
          path: LINK,
          state: 'running',
          progress: 42,
          speed: 2_100_000,
          eta: 60,
          finishing: false,
          output: null,
          outputs: [],
          keptOriginal: false,
          largerThanOriginal: false,
          inputSize: null,
          outputSize: null,
          notice: null,
          error: null,
        },
      ],
    })
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')
    fireEvent.click(screen.getByRole('button', { name: /Download Full HD/ }))

    expect(await screen.findByText('42%')).toBeTruthy()
    expect(screen.getByText('2.1 MB/s · 1 min left')).toBeTruthy()

    act(() => {
      useJobsStore.getState().applyProgress('dl', 0, null, null, null, true)
    })

    expect(await screen.findByText('Finishing…')).toBeTruthy()
    const bar = screen.getByRole('progressbar', { name: 'Download media progress' })
    expect(bar.getAttribute('aria-valuenow')).toBeNull()
    expect(bar.firstElementChild?.className).toContain('queue-progress-indeterminate')
  })
})

describe('criterion DL-04: download the audio only', () => {
  it('DL-04 criterion 1: Audio only sends audio-only and the button reads Download audio with its size', async () => {
    const startJob = mockStartJob()
    mockAnalysis([
      { id: '1080', height: 1080, format: 'mp4', sizeBytes: 310_000_000 },
      { id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 },
    ])
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    chooseAudio()
    const audio = screen.getByRole('radio', { name: /^MP3 audio/ }) as HTMLInputElement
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

  it('DL-04: after Download the field is empty and a second link can be downloaded while the first runs', async () => {
    const startJob = mockStartJob()
    mockAnalysis([
      { id: '1080', height: 1080, format: 'mp4', sizeBytes: 310_000_000 },
      { id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 },
    ])
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')
    chooseAudio()
    fireEvent.click(screen.getByRole('button', { name: 'Download audio · 5 MB' }))
    await screen.findByRole('progressbar', { name: 'Download media progress' })

    // The field is empty and ready while the first download keeps running.
    expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe('')

    submitLink('https://vimeo.com/123456')
    await screen.findByText('How to build a stone wall that lasts')
    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalledTimes(2)
    })
  })

  it('DL-04 criterion 2: a link without video offers only Audio only, selected', async () => {
    mockAnalysis(
      [{ id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 }],
      'A podcast episode',
    )
    await openDownload()
    submitLink(LINK)

    expect(await screen.findByText('A podcast episode')).toBeTruthy()
    const radios = qualityRadios()
    expect(radios).toHaveLength(1)
    expect((radios[0] as HTMLInputElement).value).toBe('audio-only')
    expect((radios[0] as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Download audio · 5 MB' })).toBeTruthy()
  })
})

describe('criterion DL-08: one tool for a video or a sound', () => {
  it('DL-08 criterion 2: Video and Audio switch the list, and Video selects the recommended height again', async () => {
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')

    chooseAudio()
    expect(qualityRadios().map((entry) => entry.value)).toEqual(['audio-only'])
    expect(radio('audio-only').checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Download audio · 5 MB' })).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'Video' }))
    expect(radio('1080').checked).toBe(true)
    expect(qualityRadios().some((entry) => entry.value === 'audio-only')).toBe(false)
  })

  it('DL-08 criterion 3: a link without a picture shows no Video choice', async () => {
    mockAnalysis(
      [{ id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 }],
      'A podcast episode',
    )
    await openDownload()
    submitLink(LINK)
    await screen.findByText('A podcast episode')

    expect(screen.queryByRole('radio', { name: 'Video' })).toBeNull()
    expect(radio('audio-only').checked).toBe(true)
  })

  it('DL-08 criterion: leaving Download media empties the screen, even while a download runs', async () => {
    mockStartJob()
    mockAnalysis(ALL_QUALITIES)
    const { router } = await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')
    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))
    await screen.findByRole('progressbar', { name: 'Download media progress' })

    await act(async () => {
      await router.navigate({ to: '/queue' })
    })
    // The download is in the queue.
    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()

    await act(async () => {
      await router.navigate({
        to: '/tools/$categoryId/$toolId',
        params: { categoryId: 'video', toolId: 'download-video' },
      })
    })
    // The page is empty, even though the download keeps running.
    expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe('')
    expect(screen.queryByText('How to build a stone wall that lasts')).toBeNull()
    expect(screen.queryByRole('progressbar', { name: 'Download media progress' })).toBeNull()
  })
})

describe('criterion DL-05: choose quality and format', () => {
  it('DL-05 criterion 1: the quality list shows each offered height highest first with name, resolution, format and estimated size, then Audio only', async () => {
    mockAnalysis([
      { id: '480', height: 480, format: 'mp4', sizeBytes: 72_000_000 },
      { id: '2160', height: 2160, format: 'mp4', sizeBytes: 1_900_000_000 },
      { id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 },
      { id: '1080', height: 1080, format: 'mp4', sizeBytes: 310_000_000 },
      { id: '1440', height: 1440, format: 'mp4', sizeBytes: 880_000_000 },
      { id: '720', height: 720, format: 'mp4', sizeBytes: 150_000_000 },
    ])
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    const radios = qualityRadios()
    expect(radios.map((entry) => (entry as HTMLInputElement).value)).toEqual([
      '2160',
      '1440',
      '1080',
      '720',
      '480',
    ])

    const fourK = within(radio('2160').closest('label') as HTMLElement)
    expect(fourK.getByText('4K')).toBeTruthy()
    expect(fourK.getByText('2160p · MP4')).toBeTruthy()
    expect(fourK.getByText('1.9 GB')).toBeTruthy()

    const fullHd = within(radio('1080').closest('label') as HTMLElement)
    expect(fullHd.getByText('Full HD')).toBeTruthy()
    expect(fullHd.getByText('1080p · MP4')).toBeTruthy()

    const sd = within(radio('480').closest('label') as HTMLElement)
    expect(sd.getByText('SD')).toBeTruthy()
    expect(sd.getByText('480p · MP4')).toBeTruthy()
    expect(sd.getByText('72 MB')).toBeTruthy()

    chooseAudio()
    expect(qualityRadios().map((entry) => entry.value)).toEqual(['audio-only'])
    const audio = within(radio('audio-only').closest('label') as HTMLElement)
    expect(audio.getByText('MP3 audio')).toBeTruthy()
    expect(audio.getByText('MP3 · 192 kbps')).toBeTruthy()
    expect(audio.getByText('5 MB')).toBeTruthy()
    expect(
      screen.getByText('Sizes are estimates. Only the qualities this video offers are listed.'),
    ).toBeTruthy()
  })

  it('DL-05 criterion 2: the best up to 1080p is selected and Recommended, the lowest is Smallest video', async () => {
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    expect(radio('1080').checked).toBe(true)
    expect(within(radio('1080').closest('label') as HTMLElement).getByText('Recommended')).toBeTruthy()
    expect(within(radio('480').closest('label') as HTMLElement).getByText('Smallest video')).toBeTruthy()
    expect(within(radio('2160').closest('label') as HTMLElement).queryByText('Recommended')).toBeNull()
  })

  it('DL-05 criterion 3: choosing another quality changes the button to its name and size and sends its id', async () => {
    const startJob = mockStartJob()
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    fireEvent.click(radio('2160'))

    const button = screen.getByRole('button', { name: 'Download 4K · 1.9 GB' })
    fireEvent.click(button)

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    expect(startInput(startJob).options).toEqual({ quality: '2160' })
  })

  it('DL-05 criterion 4: a quality the video does not offer is not shown', async () => {
    mockAnalysis([
      { id: '720', height: 720, format: 'mp4', sizeBytes: 150_000_000 },
      { id: '480', height: 480, format: 'mp4', sizeBytes: 72_000_000 },
      { id: 'audio-only', height: null, format: 'mp3', sizeBytes: 1_000_000 },
    ])
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    expect(qualityRadios().map((entry) => (entry as HTMLInputElement).value)).toEqual(['720', '480'])
    expect(screen.queryByRole('radio', { name: /^4K/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /^2K/ })).toBeNull()
    expect(screen.queryByRole('radio', { name: /^Full HD/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Download HD · 150 MB' })).toBeTruthy()
  })

  it('DL-05 criterion: on a Mac and above 1080p a muted line says QuickTime cannot open it', async () => {
    Object.defineProperty(window.navigator, 'platform', { configurable: true, value: 'MacIntel' })
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')

    expect(
      screen.queryByText('QuickTime Player might not open this quality. Most other video players can.'),
    ).toBeNull()

    fireEvent.click(radio('2160'))
    expect(
      await screen.findByText('QuickTime Player might not open this quality. Most other video players can.'),
    ).toBeTruthy()

    fireEvent.click(radio('1080'))
    expect(
      screen.queryByText('QuickTime Player might not open this quality. Most other video players can.'),
    ).toBeNull()
  })

  it('DL-05 criterion: the QuickTime line never shows off the Mac', async () => {
    Object.defineProperty(window.navigator, 'platform', { configurable: true, value: 'Win32' })
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')

    fireEvent.click(radio('2160'))
    expect(
      screen.queryByText('QuickTime Player might not open this quality. Most other video players can.'),
    ).toBeNull()
  })
})

describe('START-15 criterion 5: times and sizes use the aligned figures of file rows', () => {
  it('shows the video time and the quality sizes with tabular figures, not monospace', async () => {
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')

    const time = screen.getByText('3:42')
    expect(time.className).toContain('tabular-nums')
    expect(time.className).not.toContain('font-mono')

    const size = within(radio('2160').closest('label') as HTMLElement).getByText('1.9 GB')
    expect(size.className).toContain('tabular-nums')
    expect(size.className).not.toContain('font-mono')
  })
})

const RUNTIME: JsRuntimeStatus = {
  installedVersion: null,
  downloadBytes: 42_900_000,
  installedBytes: 98_100_000,
}

describe('criterion DL-03: get the extra part only when a site needs it', () => {
  const INFO = {
    url: LINK,
    title: 'How to build a stone wall that lasts',
    site: 'YouTube',
    durationSeconds: 222,
    thumbnail: THUMBNAIL,
    hasVideo: true,
    qualities: ALL_QUALITIES,
  }

  function pendingInstall() {
    let resolveInstall: (status: JsRuntimeStatus) => void = () => {}
    const install = vi.spyOn(api, 'install_js_runtime').mockImplementation(
      () =>
        new Promise<JsRuntimeStatus>((resolve) => {
          resolveInstall = resolve
        }),
    )
    let onProgress: (event: { receivedBytes: number; totalBytes: number }) => void = () => {}
    vi.spyOn(api, 'subscribe').mockImplementation((event, handler) => {
      if (event === 'js-runtime-progress') {
        onProgress = handler as (event: { receivedBytes: number; totalBytes: number }) => void
      }
      return () => {}
    })
    return {
      install,
      resolve(status: JsRuntimeStatus): void {
        resolveInstall(status)
      },
      reportProgress(event: { receivedBytes: number; totalBytes: number }): void {
        onProgress(event)
      },
    }
  }

  it('DL-03 criterion 1: analysing a YouTube link offers no extra part up front and the download runs', async () => {
    const startJob = mockStartJob()
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)

    await screen.findByText('How to build a stone wall that lasts')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Download the extra part' })).toBeNull()

    const button = screen.getByRole('button', { name: /^Download Full HD/ }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
  })

  it('DL-03 criterion 2: an analysis that needs the extra part shows the button, installs, then reads the link again', async () => {
    const analyze = vi.spyOn(api, 'analyze_link')
    analyze.mockResolvedValueOnce({ ok: false, error: { code: 'js-runtime-needed', args: {} } })
    analyze.mockResolvedValueOnce({ ok: true, info: INFO })
    vi.spyOn(api, 'get_js_runtime').mockResolvedValue(RUNTIME)
    vi.spyOn(api, 'cancel_js_runtime_install').mockResolvedValue()
    const { install, resolve, reportProgress } = pendingInstall()

    await openDownload()
    submitLink(LINK)

    expect(await screen.findByText('This site needs a small extra part to download its videos.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Download the extra part' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/43 MB/)).toBeTruthy()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Download' }))
    await waitFor(() => {
      expect(install).toHaveBeenCalled()
    })

    act(() => {
      reportProgress({ receivedBytes: 21_450_000, totalBytes: 42_900_000 })
    })
    const progress = await screen.findByRole('progressbar', {
      name: 'Downloading the extra part',
    })
    await waitFor(() => {
      expect(progress.getAttribute('aria-valuenow')).toBe('50')
    })

    await act(async () => {
      resolve({
        installedVersion: '2.9.8',
        downloadBytes: RUNTIME.downloadBytes,
        installedBytes: RUNTIME.installedBytes,
      })
    })

    await waitFor(() => {
      expect(analyze).toHaveBeenCalledTimes(2)
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
  })

  it('DL-03 criterion 2: a failed download that needs the extra part shows the button, installs, then restarts with the same quality', async () => {
    mockAnalysis(ALL_QUALITIES)
    const startJob = mockStartJob('failed', { code: 'js-runtime-needed', args: {} })
    vi.spyOn(api, 'get_js_runtime').mockResolvedValue(RUNTIME)
    vi.spyOn(api, 'cancel_js_runtime_install').mockResolvedValue()
    const { install, resolve } = pendingInstall()

    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')

    fireEvent.click(radio('2160'))
    fireEvent.click(screen.getByRole('button', { name: /^Download 4K/ }))
    await waitFor(() => {
      expect(startJob).toHaveBeenCalledTimes(1)
    })

    expect(await screen.findByText('This site needs a small extra part to download its videos.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download the extra part' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download' }))
    await waitFor(() => {
      expect(install).toHaveBeenCalled()
    })

    await act(async () => {
      resolve({
        installedVersion: '2.9.8',
        downloadBytes: RUNTIME.downloadBytes,
        installedBytes: RUNTIME.installedBytes,
      })
    })

    await waitFor(() => {
      expect(startJob).toHaveBeenCalledTimes(2)
    })
    expect(startInput(startJob).options).toEqual({ quality: '2160' })
    expect(startInput(startJob).files).toEqual([LINK])
  })

  it('DL-03 criterion 3: a damaged component shows its message and the download is not attempted', async () => {
    const startJob = mockStartJob()
    vi.spyOn(api, 'analyze_link').mockResolvedValue({
      ok: false,
      error: { code: 'js-runtime-needed', args: {} },
    })
    vi.spyOn(api, 'get_js_runtime').mockResolvedValue(RUNTIME)
    vi.spyOn(api, 'install_js_runtime').mockRejectedValue('component-damaged')
    vi.spyOn(api, 'cancel_js_runtime_install').mockResolvedValue()
    vi.spyOn(api, 'subscribe').mockImplementation(() => () => {})

    await openDownload()
    submitLink(LINK)

    await screen.findByText('This site needs a small extra part to download its videos.')
    fireEvent.click(screen.getByRole('button', { name: 'Download the extra part' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Download' }))

    expect(
      await screen.findByText(
        'The extra part arrived damaged and was deleted. Try again, and report the problem if it keeps happening.',
      ),
    ).toBeTruthy()
    expect(startJob).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('criterion DL-07: clear the link field', () => {
  it('DL-07 criterion 1: an empty field says what to paste and offers no clear button', async () => {
    await openDownload()

    const input = screen.getByRole('textbox', { name: 'Link' })
    expect(input.getAttribute('placeholder')).toBe('Paste the link of a video or a sound')
    expect(screen.queryByRole('button', { name: 'Clear the link' })).toBeNull()
  })

  it('DL-07 criterion 2: the clear button empties the field and returns the screen to its empty state', async () => {
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)
    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear the link' }))

    const input = screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement
    expect(input.value).toBe('')
    expect(document.activeElement).toBe(input)
    expect(screen.queryByText('How to build a stone wall that lasts')).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Clear the link' })).toBeNull()
  })
})

describe('criterion DL-FOLDER: Change picks the folder of this download', () => {
  it('DL-FOLDER criterion 1: Change opens the folder picker and the download goes to the chosen folder', async () => {
    const RESULTS = '/Users/amina/Results'
    const pickFolder = vi.spyOn(api, 'pick_folder').mockResolvedValue(RESULTS)
    mockAnalysis(ALL_QUALITIES)
    const { router } = await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')
    expect(screen.getByText('Saved in Downloads')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Change' }))

    expect(await screen.findByText(`Saved in ${RESULTS}, never overwritten`)).toBeTruthy()
    expect(pickFolder).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe('/tools/video/download-video')

    const startJob = mockStartJob()
    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))

    await waitFor(() => {
      expect(startJob).toHaveBeenCalled()
    })
    expect(startInput(startJob).outputFolder).toBe(RESULTS)
    expect(useSettingsStore.getState().settings.outputFolder).toBeNull()
  })
})

describe('Paste reads the clipboard through the app, not the web view', () => {
  it('Paste puts the copied link in the field and reads it', async () => {
    const read = vi.spyOn(api, 'read_clipboard_text').mockResolvedValue(`  ${LINK}\n`)
    mockAnalysis(ALL_QUALITIES)
    await openDownload()

    fireEvent.click(screen.getByRole('button', { name: 'Paste' }))

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(1)
    expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe(LINK)
  })

  it('Paste says so when the clipboard holds no text, instead of doing nothing', async () => {
    vi.spyOn(api, 'read_clipboard_text').mockRejectedValue('clipboard-unreadable')
    const analyze = vi.spyOn(api, 'analyze_link')
    await openDownload()

    fireEvent.click(screen.getByRole('button', { name: 'Paste' }))

    expect(
      await screen.findByText(
        'Nothing to paste: the clipboard holds no text. Copy the link of the video page, then try again.',
      ),
    ).toBeTruthy()
    expect(analyze).not.toHaveBeenCalled()
  })
})

describe('START-16 criterion 2: a loading skeleton stands in for the details while the link is read', () => {
  it('shows the skeleton while analyze_link is pending, then replaces it with the details', async () => {
    let resolveAnalysis: (value: Awaited<ReturnType<typeof api.analyze_link>>) => void = () => {}
    vi.spyOn(api, 'analyze_link').mockImplementation(
      () =>
        new Promise<Awaited<ReturnType<typeof api.analyze_link>>>((resolve) => {
          resolveAnalysis = resolve
        }),
    )
    await openDownload()
    submitLink(LINK)

    const skeleton = await screen.findByTestId('download-skeleton')
    expect(skeleton.getAttribute('aria-hidden')).toBe('true')
    const status = screen.getByRole('status')
    expect(status.textContent).toContain('Checking the link')
    expect(status.className).toContain('sr-only')

    await act(async () => {
      resolveAnalysis({
        ok: true,
        info: {
          url: LINK,
          title: 'How to build a stone wall that lasts',
          site: 'YouTube',
          durationSeconds: 222,
          thumbnail: THUMBNAIL,
          hasVideo: true,
          qualities: ALL_QUALITIES,
        },
      })
    })

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(screen.queryByTestId('download-skeleton')).toBeNull()
  })
})

describe('pasting a link reads it, and a new link replaces the last error', () => {
  function pasteInField(text: string): void {
    const input = screen.getByRole('textbox', { name: 'Link' })
    fireEvent.paste(input, { clipboardData: { getData: () => text } })
  }

  it('reads the details as soon as a link is pasted in the field, without pressing Enter', async () => {
    mockAnalysis(ALL_QUALITIES)
    await openDownload()

    pasteInField(`  ${LINK} `)

    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe(LINK)
  })

  it('removes the error of a wrong link when a new link is pasted', async () => {
    const analyze = vi.spyOn(api, 'analyze_link')
    analyze.mockResolvedValueOnce({ ok: false, error: { code: 'link-unsupported', args: {} } })
    await openDownload()

    pasteInField('https://example.com/not-a-video')
    const message = 'This link cannot be downloaded. Copy the address of the video page and try again.'
    expect(await screen.findByText(message)).toBeTruthy()

    let resolveSecond: (value: Awaited<ReturnType<typeof api.analyze_link>>) => void = () => {}
    analyze.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSecond = resolve
        }),
    )
    pasteInField(LINK)

    expect(screen.queryByText(message)).toBeNull()
    await act(async () => {
      resolveSecond({
        ok: true,
        info: {
          url: LINK,
          title: 'How to build a stone wall that lasts',
          site: 'YouTube',
          durationSeconds: 222,
          thumbnail: THUMBNAIL,
          hasVideo: true,
          qualities: ALL_QUALITIES,
        },
      })
    })
    expect(await screen.findByText('How to build a stone wall that lasts')).toBeTruthy()
    expect(screen.queryByText(message)).toBeNull()
  })

  it('ignores the late answer of an earlier link', async () => {
    const analyze = vi.spyOn(api, 'analyze_link')
    let resolveFirst: (value: Awaited<ReturnType<typeof api.analyze_link>>) => void = () => {}
    analyze.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve
        }),
    )
    await openDownload()
    pasteInField('https://example.com/slow')

    analyze.mockResolvedValueOnce({ ok: false, error: { code: 'link-private', args: {} } })
    pasteInField('https://www.youtube.com/watch?v=private')
    const privateMessage =
      'This video is private or no longer available. Check that it opens in your browser.'
    expect(await screen.findByText(privateMessage)).toBeTruthy()

    await act(async () => {
      resolveFirst({ ok: false, error: { code: 'link-unsupported', args: {} } })
    })
    expect(screen.getByText(privateMessage)).toBeTruthy()
    expect(
      screen.queryByText('This link cannot be downloaded. Copy the address of the video page and try again.'),
    ).toBeNull()
  })
})

describe('a new link starts over', () => {
  it('removes the last download message when a new link is pasted', async () => {
    mockStartJob('done')
    mockAnalysis(ALL_QUALITIES)
    await openDownload()
    submitLink(LINK)
    await screen.findByText('How to build a stone wall that lasts')
    fireEvent.click(screen.getByRole('button', { name: /^Download Full HD/ }))
    expect(await screen.findByText(/^Done\./)).toBeTruthy()

    const input = screen.getByRole('textbox', { name: 'Link' })
    fireEvent.paste(input, { clipboardData: { getData: () => 'https://vimeo.com/123456' } })

    await screen.findByText('How to build a stone wall that lasts')
    expect(screen.queryByText(/^Done\./)).toBeNull()
  })
})
