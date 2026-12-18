import { PhysicalPosition } from '@tauri-apps/api/dpi'
import type { DragDropEvent } from '@tauri-apps/api/webview'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import type {
  ClassifiedFile,
  ConvertOptions,
  DownloadInfo as EngineDownloadInfo,
  Format,
  ItemState as EngineItemState,
  Job as EngineJob,
  JobDone as EngineJobDone,
  JobFailed as EngineJobFailed,
  JobItemState as EngineJobItemState,
  JobProgress as EngineJobProgress,
  SettingsView,
  StorageUsage,
  ToolInfo,
} from '../bindings'
import type { FileDragEvent, JobItemStateEvent, JobProgressEvent } from './api'
import { createApi } from './api'
import { connectJobEvents, loadJobs } from './bridge'
import { createMockApi, mockApi } from './mock'
import { createTauriApi } from './tauri'
import { useJobsStore } from '../stores/jobs'
import { TOOLS, operationOf } from '@/lib/catalog'

const { commands, events } = vi.hoisted(() => ({
  commands: {
    app_version: vi.fn(),
    open_project_page: vi.fn(),
    list_tools: vi.fn(),
    classify_files: vi.fn(),
    count_pdf_pages: vi.fn(),
    analyze_link: vi.fn(),
    get_js_runtime: vi.fn(),
    install_js_runtime: vi.fn(),
    cancel_js_runtime_install: vi.fn(),
    check_app_update: vi.fn(),
    download_app_update: vi.fn(),
    install_app_update: vi.fn(),
    get_settings: vi.fn(),
    set_settings: vi.fn(),
    open_logs_folder: vi.fn(),
    open_third_party_licenses: vi.fn(),
    pick_files: vi.fn(),
    pick_folder: vi.fn(),
    start_job: vi.fn(),
    retry_items: vi.fn(),
    cancel_job: vi.fn(),
    remove_job: vi.fn(),
    list_jobs: vi.fn(),
    clear_finished: vi.fn(),
    reveal_in_folder: vi.fn(),
    get_storage_usage: vi.fn(),
    clear_storage: vi.fn(),
    free_up_space: vi.fn(),
  },
  events: {
    job_progress: vi.fn(),
    job_item_state: vi.fn(),
    job_done: vi.fn(),
    job_failed: vi.fn(),
    js_runtime_progress: vi.fn(),
    app_update_progress: vi.fn(),
    app_update_available: vi.fn(),
  },
}))

vi.mock('../bindings', () => ({ commands, events }))

const { webview } = vi.hoisted(() => ({ webview: { onDragDropEvent: vi.fn() } }))
vi.mock('@tauri-apps/api/webview', () => ({ getCurrentWebview: () => webview }))

const USED_COMMANDS = [
  'app_version',
  'pick_files',
  'pick_folder',
  'list_tools',
  'classify_files',
  'count_pdf_pages',
  'analyze_link',
  'get_js_runtime',
  'install_js_runtime',
  'cancel_js_runtime_install',
  'check_app_update',
  'download_app_update',
  'install_app_update',
  'get_settings',
  'set_settings',
  'open_logs_folder',
  'open_third_party_licenses',
  'pick_files',
  'pick_folder',
  'start_job',
  'retry_items',
  'cancel_job',
  'remove_job',
  'list_jobs',
  'clear_finished',
  'reveal_in_folder',
  'get_storage_usage',
  'clear_storage',
  'free_up_space',
  'open_project_page',
] as const

beforeEach(() => {
  vi.resetAllMocks()
})

const SETTINGS_VIEW: SettingsView = {
  schema_version: 1,
  language: 'fr',
  system_language: 'en',
  theme: 'dark',
  output_folder: null,
  welcome_seen: true,
  sidebar_collapsed: true,
  download_reminder_seen: true,
  dismissed_update_version: null,
}

describe('criterion 1: given a new command in Rust, when bindings are generated, then bindings.ts contains its typed function', () => {
  it('declares the commands as typed functions, and the Tauri api calls them', async () => {
    const { commands: generated } = await vi.importActual<typeof import('../bindings')>('../bindings')
    for (const name of USED_COMMANDS) {
      expect(generated[name]).toBeTypeOf('function')
    }

    commands.app_version.mockResolvedValue('0.1.0')
    commands.pick_files.mockResolvedValue([])
    commands.pick_folder.mockResolvedValue(null)
    commands.list_tools.mockResolvedValue([])
    commands.classify_files.mockResolvedValue([
      { path: '/home/you/a.pdf', kind: 'pdf', error: null } satisfies ClassifiedFile,
    ])
    commands.count_pdf_pages.mockResolvedValue(20)
    commands.analyze_link.mockResolvedValue({
      url: 'https://vimeo.com/123456',
      title: 'A short clip',
      site: 'vimeo.com',
      duration_seconds: 60,
      thumbnail: null,
      has_video: true,
      qualities: [],
    } satisfies EngineDownloadInfo)
    commands.get_js_runtime.mockResolvedValue({
      installed_version: null,
      download_bytes: 42_900_000,
      installed_bytes: 98_100_000,
    })
    commands.install_js_runtime.mockResolvedValue({
      installed_version: '2.9.8',
      download_bytes: 42_900_000,
      installed_bytes: 98_100_000,
    })
    commands.cancel_js_runtime_install.mockResolvedValue(null)
    commands.get_settings.mockResolvedValue(SETTINGS_VIEW)
    commands.set_settings.mockResolvedValue(SETTINGS_VIEW)
    commands.open_logs_folder.mockResolvedValue(null)
    commands.open_third_party_licenses.mockResolvedValue(null)
    commands.pick_files.mockResolvedValue([])
    commands.pick_folder.mockResolvedValue(null)
    commands.start_job.mockResolvedValue('7')
    commands.retry_items.mockResolvedValue('8')
    commands.cancel_job.mockResolvedValue(null)
    commands.remove_job.mockResolvedValue(null)
    commands.list_jobs.mockResolvedValue([])
    commands.clear_finished.mockResolvedValue(null)
    commands.reveal_in_folder.mockResolvedValue(null)
    const api = createTauriApi(createMockApi())

    await api.app_version()
    await api.list_tools()
    await api.classify_files(['/home/you/a.pdf'])
    await api.count_pdf_pages('/home/you/a.pdf')
    await api.analyze_link('https://vimeo.com/123456')
    await api.get_js_runtime()
    await api.install_js_runtime()
    await api.cancel_js_runtime_install()
    await api.get_settings()
    await api.set_settings({ theme: 'dark' })
    await api.open_logs_folder()
    await api.open_third_party_licenses()
    await api.pick_files()
    await api.pick_folder()
    await api.start_job({ toolId: 'convert-images', files: ['/home/you/a.png'], options: {} })
    await api.retry_items('7', ['/home/you/a.png'])
    await api.cancel_job('7')
    await api.remove_job('7')
    await api.list_jobs()
    await api.clear_finished()
    await api.reveal_in_folder('/home/you/a.pdf')

    expect(commands.app_version).toHaveBeenCalledOnce()
    expect(commands.list_tools).toHaveBeenCalledOnce()
    expect(commands.classify_files).toHaveBeenCalledWith(['/home/you/a.pdf'])
    expect(commands.count_pdf_pages).toHaveBeenCalledWith('/home/you/a.pdf')
    expect(commands.analyze_link).toHaveBeenCalledWith('https://vimeo.com/123456')
    expect(commands.get_js_runtime).toHaveBeenCalledOnce()
    expect(commands.install_js_runtime).toHaveBeenCalledOnce()
    expect(commands.cancel_js_runtime_install).toHaveBeenCalledOnce()
    expect(commands.get_settings).toHaveBeenCalledOnce()
    expect(commands.set_settings).toHaveBeenCalledWith({ theme: 'dark' })
    expect(commands.open_logs_folder).toHaveBeenCalledOnce()
    expect(commands.open_third_party_licenses).toHaveBeenCalledOnce()
    expect(commands.pick_files).toHaveBeenCalledOnce()
    expect(commands.pick_folder).toHaveBeenCalledOnce()
    expect(commands.start_job).toHaveBeenCalledWith('image_convert', ['/home/you/a.png'], {}, null)
    expect(commands.retry_items).toHaveBeenCalledWith('7', ['/home/you/a.png'])
    expect(commands.cancel_job).toHaveBeenCalledWith('7')
    expect(commands.remove_job).toHaveBeenCalledWith('7')
    expect(commands.list_jobs).toHaveBeenCalledOnce()
    expect(commands.clear_finished).toHaveBeenCalledOnce()
    expect(commands.reveal_in_folder).toHaveBeenCalledWith('/home/you/a.pdf')
  })
})

describe('criterion 2: given the generated bindings are out of date, then CI fails', () => {
  it('only calls commands the generated bindings declare', async () => {
    const { commands: generated } = await vi.importActual<typeof import('../bindings')>('../bindings')

    const called = commandsCalledByInterface(resolve(process.cwd(), 'src'))
    const undeclared = called.filter((name) => !(name in generated))

    expect(called.length).toBeGreaterThan(0)
    expect(undeclared).toEqual([])
  })
})

describe('criterion 3: given an options struct with defaults, then bindings.ts has its TypeScript type', () => {
  it('options with defaults give one schema for MCP and TypeScript', () => {
    const defaults: ConvertOptions = {}
    const options: ConvertOptions = { quality: 75, keep_metadata: false, format: 'jpg' }

    expect(defaults).toEqual({})
    expect(options.quality).toBe(75)
    expect(options.keep_metadata).toBe(false)
    expectTypeOf(defaults).toEqualTypeOf<ConvertOptions>()
    expectTypeOf<ConvertOptions['format']>().toEqualTypeOf<Format | undefined>()
  })
})

describe('the Tauri api translates what the engine sends', () => {
  it('maps the engine file kinds to the groups the screens use', async () => {
    const files: ClassifiedFile[] = [
      { path: '/a.pdf', kind: 'pdf', error: null },
      { path: '/b.heic', kind: 'heic', error: null },
      { path: '/c.mov', kind: 'mov', error: null },
      { path: '/d.wav', kind: 'wav', error: null },
      { path: '/e.zip', kind: 'zip', error: null },
    ]
    commands.classify_files.mockResolvedValue(files)

    const classified = await createTauriApi(createMockApi()).classify_files(files.map((file) => file.path))

    expect(classified.map((file) => file.kind)).toEqual(['pdf', 'image', 'video', 'audio', 'other'])
    expect(classified.map((file) => file.format)).toEqual(['pdf', 'heic', 'mov', 'wav', 'zip'])
    expect(classified.map((file) => file.path)).toEqual(files.map((file) => file.path))
  })

  it('gives the convert screen the concrete format the engine detected', async () => {
    commands.classify_files.mockResolvedValue([
      { path: '/photo.jpg', kind: 'heic', error: null } satisfies ClassifiedFile,
    ])

    const [file] = await createTauriApi(createMockApi()).classify_files(['/photo.jpg'])

    expect(file).toMatchObject({ kind: 'image', format: 'heic' })
  })

  it('groups a file the engine could not read as other and keeps its error code', async () => {
    commands.classify_files.mockResolvedValue([
      { path: '/missing.pdf', kind: null, error: 'file-unreadable' } satisfies ClassifiedFile,
    ])

    const [file] = await createTauriApi(createMockApi()).classify_files(['/missing.pdf'])

    expect(file.kind).toBe('other')
    expect(file.error).toBe('file-unreadable')
  })

  it('carries the notice of a done item that kept no output', async () => {
    commands.list_jobs.mockResolvedValue([
      {
        id: '9',
        tool_id: 'pdf_compress',
        origin: 'user',
        state: 'done',
        skipped: 0,
        items: [
          {
            path: '/docs/scan.pdf',
            size: 18_400_000,
            state: { state: 'done', notice: { code: 'not-smaller', args: { name: 'scan.pdf' } } },
            outputs: [],
          },
        ],
      },
    ] satisfies EngineJob[])

    const [job] = await createTauriApi(createMockApi()).list_jobs()

    expect(job?.toolId).toBe('compress-pdf')
    expect(job?.items[0]?.notice).toEqual({ code: 'not-smaller', args: { name: 'scan.pdf' } })
    expect(job?.items[0]?.output).toBeNull()
  })

  it('maps the kinds a tool accepts to the groups the screens use, without duplicates', async () => {
    const tools: ToolInfo[] = [
      { id: 'images-pdf', accepts: ['jpeg', 'png', 'jpeg'], options_schema: {}, resource: 'cpu' },
    ]
    commands.list_tools.mockResolvedValue(tools)

    const listed = await createTauriApi(createMockApi()).list_tools()

    expect(listed).toEqual([{ id: 'images-pdf', accepts: ['image'] }])
  })
})

describe('DL-01: the link analysis crosses the bridge as typed values', () => {
  it('maps the snake_case fields and a null duration to the screen shape', async () => {
    commands.analyze_link.mockResolvedValue({
      url: 'https://www.youtube.com/watch?v=8hP9D6kZseM',
      title: 'How to build a stone wall that lasts',
      site: 'youtube.com',
      duration_seconds: null,
      thumbnail: 'data:image/jpeg;base64,AAAA',
      has_video: true,
      qualities: [{ id: '1080', height: 1080, format: 'MP4', size_bytes: 310_000_000 }],
    } satisfies EngineDownloadInfo)

    const analysis = await createTauriApi(createMockApi()).analyze_link(
      'https://www.youtube.com/watch?v=8hP9D6kZseM',
    )

    expect(analysis).toEqual({
      ok: true,
      info: {
        url: 'https://www.youtube.com/watch?v=8hP9D6kZseM',
        title: 'How to build a stone wall that lasts',
        site: 'youtube.com',
        durationSeconds: null,
        thumbnail: 'data:image/jpeg;base64,AAAA',
        hasVideo: true,
        qualities: [{ id: '1080', height: 1080, format: 'MP4', sizeBytes: 310_000_000 }],
      },
    })
  })

  it('turns a rejected analysis into a plain error code', async () => {
    commands.analyze_link.mockRejectedValue('link-private')

    const analysis = await createTauriApi(createMockApi()).analyze_link(
      'https://www.youtube.com/watch?v=private',
    )

    expect(analysis).toEqual({ ok: false, error: { code: 'link-private', args: {} } })
  })
})

describe('DL-03: the extra part crosses the bridge as typed values', () => {
  it('maps the runtime status and keeps the install error code', async () => {
    commands.get_js_runtime.mockResolvedValue({
      installed_version: null,
      download_bytes: 42_900_000,
      installed_bytes: 98_100_000,
    })
    commands.install_js_runtime.mockResolvedValue({
      installed_version: '2.9.8',
      download_bytes: 42_900_000,
      installed_bytes: 98_100_000,
    })
    const api = createTauriApi(createMockApi())

    expect(await api.get_js_runtime()).toEqual({
      installedVersion: null,
      downloadBytes: 42_900_000,
      installedBytes: 98_100_000,
    })
    expect(await api.install_js_runtime()).toEqual({
      installedVersion: '2.9.8',
      downloadBytes: 42_900_000,
      installedBytes: 98_100_000,
    })

    commands.install_js_runtime.mockRejectedValue('component-damaged')
    await expect(api.install_js_runtime()).rejects.toBe('component-damaged')
  })

  it('turns the js-runtime-progress event into bytes', () => {
    const listeners: ((payload: { received_bytes: number; total_bytes: number }) => void)[] = []
    events.js_runtime_progress.mockImplementation((handler) => {
      listeners.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: { receivedBytes: number; totalBytes: number }[] = []
    const off = api.subscribe('js-runtime-progress', (event) => received.push(event))

    listeners[0]?.({ received_bytes: 21_450_000, total_bytes: 42_900_000 })

    expect(received).toEqual([{ receivedBytes: 21_450_000, totalBytes: 42_900_000 }])
    off()
  })
})

describe('UPD-01: the app update crosses the bridge as typed values', () => {
  it('maps the update and calls download and install through the commands', async () => {
    commands.check_app_update.mockResolvedValue({
      version: '0.2.0',
      notes: 'Faster PDF compression.',
      size_bytes: 24_000_000,
      installable: true,
    })
    commands.download_app_update.mockResolvedValue(undefined)
    commands.install_app_update.mockResolvedValue(undefined)
    const api = createTauriApi(createMockApi())

    expect(await api.check_app_update()).toEqual({
      version: '0.2.0',
      notes: 'Faster PDF compression.',
      sizeBytes: 24_000_000,
      installable: true,
    })
    await api.download_app_update()
    await api.install_app_update()

    expect(commands.download_app_update).toHaveBeenCalledOnce()
    expect(commands.install_app_update).toHaveBeenCalledOnce()
  })

  it('maps the app-update-available and app-update-progress events', () => {
    const available: ((payload: unknown) => void)[] = []
    events.app_update_available.mockImplementation((handler) => {
      available.push(handler)
      return Promise.resolve(() => {})
    })
    const progress: ((payload: { received_bytes: number; total_bytes: number }) => void)[] = []
    events.app_update_progress.mockImplementation((handler) => {
      progress.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: unknown[] = []
    api.subscribe('app-update-available', (event) => received.push(event))
    const bytes: { receivedBytes: number; totalBytes: number }[] = []
    api.subscribe('app-update-progress', (event) => bytes.push(event))

    available[0]?.({ version: '0.2.0', notes: null, size_bytes: null, installable: false })
    progress[0]?.({ received_bytes: 1_000, total_bytes: 24_000_000 })

    expect(received).toEqual([{ version: '0.2.0', notes: null, sizeBytes: null, installable: false }])
    expect(bytes).toEqual([{ receivedBytes: 1_000, totalBytes: 24_000_000 }])
  })
})

describe('PDF-02: the split screen asks Rust for the page count', () => {
  it('count_pdf_pages calls the Rust command and returns its count', async () => {
    commands.count_pdf_pages.mockResolvedValue(20)

    const pages = await createTauriApi(createMockApi()).count_pdf_pages('/home/you/report-2026.pdf')

    expect(commands.count_pdf_pages).toHaveBeenCalledWith('/home/you/report-2026.pdf')
    expect(pages).toBe(20)
  })

  it('keeps the code the Rust command rejects with when the count fails', async () => {
    commands.count_pdf_pages.mockRejectedValue('pdf-encrypted')

    await expect(createTauriApi(createMockApi()).count_pdf_pages('/home/you/report-2026.pdf')).rejects.toBe(
      'pdf-encrypted',
    )
  })
})

describe('About: the version comes from Rust', () => {
  it('app_version returns the version the command reports', async () => {
    commands.app_version.mockResolvedValue('0.1.0')

    const version = await createTauriApi(createMockApi()).app_version()

    expect(commands.app_version).toHaveBeenCalledOnce()
    expect(version).toBe('0.1.0')
  })
})

describe('START-05: the settings cross the bridge as typed values', () => {
  it('reads the saved language and the system language separately', async () => {
    commands.get_settings.mockResolvedValue({ ...SETTINGS_VIEW, language: null, system_language: 'fr' })

    const settings = await createTauriApi(createMockApi()).get_settings()

    expect(settings).toEqual({
      theme: 'dark',
      language: null,
      systemLanguage: 'fr',
      sidebarCollapsed: true,
      outputFolder: null,
      welcomeSeen: true,
      downloadReminderSeen: true,
      dismissedUpdateVersion: null,
    })
  })

  it('sends only the fields that changed, and a null resets a field', async () => {
    commands.set_settings.mockResolvedValue(SETTINGS_VIEW)
    const api = createTauriApi(createMockApi())

    await api.set_settings({ theme: 'dark' })
    expect(commands.set_settings).toHaveBeenLastCalledWith({ theme: 'dark' })

    await api.set_settings({ language: null })
    expect(commands.set_settings).toHaveBeenLastCalledWith({ language: null })

    await api.set_settings({ language: 'fr', sidebarCollapsed: true })
    expect(commands.set_settings).toHaveBeenLastCalledWith({
      language: 'fr',
      sidebar_collapsed: true,
    })
  })

  it('keeps the error code the backend returns for a refused save', async () => {
    commands.set_settings.mockRejectedValue('settings-newer-version')

    await expect(createTauriApi(createMockApi()).set_settings({ theme: 'dark' })).rejects.toBe(
      'settings-newer-version',
    )
  })
})

describe('FND-03: the real job commands and events feed the queue inside Tauri', () => {
  it('criterion 1: given jobs of every kind, when list_jobs runs, then each job and item state arrives', async () => {
    const jobs: EngineJob[] = [
      {
        id: '1',
        tool_id: 'merge-pdf',
        origin: 'user',
        state: 'queued',
        skipped: 0,
        items: [{ path: '/a.pdf', size: 1_000, state: { state: 'queued' }, outputs: [] }],
      },
      {
        id: '2',
        tool_id: 'convert-video',
        origin: 'user',
        state: 'running',
        skipped: 0,
        items: [{ path: '/b.mov', size: 2_000, state: { state: 'running' }, outputs: [] }],
      },
      {
        id: '3',
        tool_id: 'download-video',
        origin: 'user',
        state: 'done',
        skipped: 0,
        items: [{ path: '/c.mp4', size: 3_000, state: { state: 'done' }, outputs: [] }],
      },
      {
        id: '4',
        tool_id: 'test_wait',
        origin: 'assistant',
        state: 'failed',
        skipped: 0,
        items: [
          {
            path: '/fail.pdf',
            size: 4_000,
            state: { state: 'failed', error: { code: 'test-wait-failed', args: {} } },
            outputs: [],
          },
        ],
      },
    ]
    commands.list_jobs.mockResolvedValue(jobs)

    const listed = await createTauriApi(createMockApi()).list_jobs()

    expect(listed.map((job) => job.state)).toEqual(['queued', 'running', 'done', 'failed'])
    expect(listed.map((job) => job.toolId)).toEqual([
      'merge-pdf',
      'convert-video',
      'download-video',
      'test_wait',
    ])
    expect(listed[2]?.items[0]?.progress).toBe(100)
    expect(listed[3]?.items[0]?.error).toEqual({ code: 'test-wait-failed', args: {} })
    expect(listed[3]?.error?.code).toBe('test-wait-failed')
  })

  it('job items take their input and output sizes from Rust', async () => {
    commands.list_jobs.mockResolvedValue([
      {
        id: '8',
        tool_id: 'compress-pdf',
        origin: 'user',
        state: 'done',
        skipped: 0,
        items: [
          {
            path: '/home/you/report.pdf',
            size: 4_900_000,
            state: { state: 'done' },
            outputs: [
              { path: '/home/you/report-result.pdf', size: 1_000_000, kept_original: false },
              { path: '/home/you/report-pages.pdf', size: 200_000, kept_original: false },
            ],
          },
          {
            path: '/home/you/notes.pdf',
            size: 300_000,
            state: { state: 'queued' },
            outputs: [],
          },
        ],
      },
    ] satisfies EngineJob[])

    const [job] = await createTauriApi(createMockApi()).list_jobs()

    expect(job?.items[0]).toMatchObject({
      output: '/home/you/report-result.pdf',
      inputSize: 4_900_000,
      outputSize: 1_200_000,
    })
    expect(job?.items[1]).toMatchObject({
      output: null,
      inputSize: 300_000,
      outputSize: null,
    })
  })

  it('an output marked kept_original shows the item as kept', async () => {
    commands.list_jobs.mockResolvedValue([
      {
        id: '9',
        tool_id: 'image_compress',
        origin: 'user',
        state: 'done',
        skipped: 0,
        items: [
          {
            path: '/home/you/Pictures/beach.jpg',
            size: 4_200_000,
            state: { state: 'done' },
            outputs: [
              {
                path: '/home/you/Pictures/beach-compressed.jpg',
                size: 4_200_000,
                kept_original: true,
              },
            ],
          },
        ],
      },
    ] satisfies EngineJob[])

    const [job] = await createTauriApi(createMockApi()).list_jobs()

    expect(job?.toolId).toBe('compress-images')
    expect(job?.items[0]).toMatchObject({
      output: '/home/you/Pictures/beach-compressed.jpg',
      keptOriginal: true,
    })
  })

  it('criterion 2: given a running job, when it reports progress, then each item named in the event receives it', () => {
    const listeners: ((payload: EngineJobProgress) => void)[] = []
    events.job_progress.mockImplementation((handler) => {
      listeners.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: JobProgressEvent[] = []
    const off = api.subscribe('job-progress', (event) => received.push(event))

    listeners[0]?.({
      job_id: '7',
      items: [
        { item: 1, progress: { type: 'percent', value: 40 } },
        { item: 2, progress: { type: 'unknown' } },
      ],
    })

    expect(received).toEqual([
      { jobId: '7', item: 1, progress: 40, speed: null, eta: null, finishing: false },
      { jobId: '7', item: 2, progress: null, speed: null, eta: null, finishing: false },
    ])
    off()
  })

  it('criterion 3: given a running job, when it is cancelled, then cancel_job reaches Rust and the item state comes from its event', async () => {
    commands.cancel_job.mockResolvedValue(null)
    const listeners: ((payload: EngineJobItemState) => void)[] = []
    events.job_item_state.mockImplementation((handler) => {
      listeners.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: JobItemStateEvent[] = []
    api.subscribe('job-item-state', (event) => received.push(event))

    await api.cancel_job('7')
    listeners[0]?.({ job_id: '7', item: 0, state: { state: 'cancelled' } })

    expect(commands.cancel_job).toHaveBeenCalledWith('7')
    expect(received).toEqual([{ jobId: '7', item: 0, state: 'cancelled', error: null, notice: null }])
  })

  it('criterion 4: given a batch of 10 files where one fails, then 9 are done and 1 is failed with its code', async () => {
    useJobsStore.getState().setJobs([])
    const paths = Array.from({ length: 10 }, (_, index) => `/photo-${index}.jpg`)
    const items = paths.map((path, index): EngineJob['items'][number] => ({
      path,
      size: 1_000,
      state:
        index === 4 ? { state: 'failed', error: { code: 'test-wait-failed', args: {} } } : { state: 'done' },
      outputs: [],
    }))
    commands.start_job.mockResolvedValue('12')
    commands.list_jobs.mockResolvedValue([
      { id: '12', tool_id: 'image_convert', origin: 'user', state: 'done', skipped: 1, items },
    ] satisfies EngineJob[])
    const itemListeners: ((payload: EngineJobItemState) => void)[] = []
    const doneListeners: ((payload: EngineJobDone) => void)[] = []
    events.job_progress.mockResolvedValue(() => {})
    events.job_failed.mockResolvedValue(() => {})
    events.job_item_state.mockImplementation((handler) => {
      itemListeners.push(handler)
      return Promise.resolve(() => {})
    })
    events.job_done.mockImplementation((handler) => {
      doneListeners.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const disconnect = connectJobEvents(api)

    useJobsStore.getState().addJob(await api.start_job({ toolId: 'convert-images', files: paths }))
    paths.forEach((_, index) => {
      itemListeners[0]?.({
        job_id: '12',
        item: index,
        state:
          index === 4
            ? { state: 'failed', error: { code: 'test-wait-failed', args: {} } }
            : { state: 'done' },
      })
    })

    const midway = useJobsStore.getState().jobs[0]
    expect(midway?.items.filter((item) => item.state === 'done')).toHaveLength(9)
    expect(midway?.items[4]?.error?.code).toBe('test-wait-failed')

    doneListeners[0]?.({ job_id: '12', skipped: 1 })

    await vi.waitFor(() => {
      const job = useJobsStore.getState().jobs[0]
      expect(job?.state).toBe('done')
      expect(job?.skipped).toBe(1)
      expect(job?.items.filter((item) => item.state === 'done')).toHaveLength(9)
      expect(job?.items.filter((item) => item.state === 'failed')).toHaveLength(1)
      expect(job?.items[4]?.error?.code).toBe('test-wait-failed')
      // list_jobs came back on job-done with the sizes the events do not carry.
      expect(job?.items[0]?.inputSize).toBe(1_000)
    })
    disconnect()
  })

  it('hands the queue a queued job as soon as start_job returns its id', async () => {
    commands.start_job.mockResolvedValue('7')
    const started = await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.png'],
      options: { quality: 80 },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'image_convert',
      ['/home/you/photo.png'],
      { quality: 80 },
      null,
    )
    expect(started).toMatchObject({ id: '7', toolId: 'convert-images', state: 'queued', origin: 'user' })
    expect(started.items.map((item) => item.state)).toEqual(['queued'])
  })

  it('turns a rejected start_job into a failed job the tool screen and the queue can show', async () => {
    commands.start_job.mockRejectedValue('options-invalid')
    const invalid = await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.png'],
    })

    expect(invalid.state).toBe('failed')
    expect(invalid.error?.code).toBe('options-invalid')
    expect(invalid.items.map((item) => item.state)).toEqual(['failed'])

    commands.start_job.mockRejectedValue('file-kind-not-accepted')
    const wrongKind = await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.heic'],
    })

    expect(wrongKind.state).toBe('failed')
    expect(wrongKind.error).toEqual({
      code: 'file-kind-not-accepted',
      args: { name: 'photo.heic' },
    })
    expect(wrongKind.items[0]?.error?.code).toBe('file-kind-not-accepted')

    commands.start_job.mockRejectedValue('unknown-tool')
    const unknown = await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.png'],
    })

    expect(unknown.state).toBe('failed')
    expect(unknown.error?.code).toBe('unknown-tool')
  })

  it('keeps the createdAt of a job the adapter did not start stable across list_jobs', async () => {
    commands.list_jobs.mockResolvedValue([
      { id: '5', tool_id: 'merge-pdf', origin: 'user', state: 'queued', skipped: 0, items: [] },
    ] satisfies EngineJob[])
    const api = createTauriApi(createMockApi())

    const first = await api.list_jobs()
    const second = await api.list_jobs()

    expect(second[0]?.createdAt).toBe(first[0]?.createdAt)
  })

  it('keeps the outputs and sizes the store has when list_jobs does not return them', async () => {
    useJobsStore.getState().setJobs([
      {
        id: '7',
        toolId: 'compress-pdf',
        state: 'running',
        origin: 'user',
        skipped: 0,
        items: [
          {
            path: '/home/you/report.pdf',
            state: 'running',
            progress: 80,
            speed: null,
            eta: null,
            finishing: false,
            output: '/home/you/report-result.pdf',
            outputs: [{ path: '/home/you/report-result.pdf', size: 1_200_000, keptOriginal: false }],
            keptOriginal: false,
            largerThanOriginal: false,
            inputSize: 4_900_000,
            outputSize: 1_200_000,
            notice: null,
            error: null,
          },
        ],
        createdAt: '2026-01-01T00:00:00.000Z',
        error: null,
      },
    ])
    commands.list_jobs.mockResolvedValue([
      {
        id: '7',
        tool_id: 'compress-pdf',
        origin: 'user',
        state: 'done',
        skipped: 0,
        items: [{ path: '/home/you/report.pdf', size: 4_900_000, state: { state: 'done' }, outputs: [] }],
      },
    ] satisfies EngineJob[])

    await loadJobs(createTauriApi(createMockApi()))

    const [job] = useJobsStore.getState().jobs
    expect(job?.state).toBe('done')
    expect(job?.items[0]).toMatchObject({
      output: '/home/you/report-result.pdf',
      inputSize: 4_900_000,
      outputSize: 1_200_000,
    })
  })

  it('sends the job-failed event to the store without inventing a job-level error', () => {
    const listeners: ((payload: EngineJobFailed) => void)[] = []
    events.job_failed.mockImplementation((handler) => {
      listeners.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: { jobId: string; error: unknown }[] = []
    api.subscribe('job-failed', (event) => received.push(event))

    listeners[0]?.({ job_id: '9' })

    expect(received).toEqual([{ jobId: '9', error: null }])
  })

  it("carries the arguments of a failed item's error from the engine", async () => {
    const failedState: EngineItemState = {
      state: 'failed',
      error: { code: 'file-kind-not-accepted', args: { name: 'scan.pdf' } },
    }
    const listeners: ((payload: EngineJobItemState) => void)[] = []
    events.job_item_state.mockImplementation((handler) => {
      listeners.push(handler)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: JobItemStateEvent[] = []
    api.subscribe('job-item-state', (event) => received.push(event))

    listeners[0]?.({ job_id: '3', item: 0, state: failedState })

    expect(received[0]?.error).toEqual({
      code: 'file-kind-not-accepted',
      args: { name: 'scan.pdf' },
    })

    commands.list_jobs.mockResolvedValue([
      {
        id: '3',
        tool_id: 'merge-pdf',
        origin: 'user',
        state: 'failed',
        skipped: 0,
        items: [{ path: '/scan.pdf', size: 1_000, state: failedState, outputs: [] }],
      },
    ] satisfies EngineJob[])

    const [job] = await api.list_jobs()
    expect(job?.items[0]?.error).toEqual({
      code: 'file-kind-not-accepted',
      args: { name: 'scan.pdf' },
    })
  })

  it('asks Rust to forget the finished jobs when the queue is cleared', async () => {
    commands.clear_finished.mockResolvedValue(null)

    await createTauriApi(createMockApi()).clear_finished()

    expect(commands.clear_finished).toHaveBeenCalledOnce()
  })

  it('stops listening when unsubscribed, even before the listener is attached', async () => {
    let resolveAttach: ((stop: () => void) => void) | undefined
    const unlisten = vi.fn()
    events.job_progress.mockImplementation(
      () =>
        new Promise<() => void>((resolve) => {
          resolveAttach = resolve
        }),
    )
    const api = createTauriApi(createMockApi())
    const off = api.subscribe('job-progress', () => {})

    off()
    resolveAttach?.(unlisten)

    await vi.waitFor(() => {
      expect(unlisten).toHaveBeenCalledOnce()
    })
  })

  it('reports a listener that cannot be attached', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    events.job_done.mockRejectedValue(new Error('no bus'))

    createTauriApi(createMockApi()).subscribe('job-done', () => {})

    await vi.waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith('job-done: listener not attached', expect.any(Error))
    })
    consoleError.mockRestore()
  })
})

describe('JOB-01: the engine operations and origins drive the queue', () => {
  it('start_job sends the engine operation id of the tool', async () => {
    commands.start_job.mockResolvedValue('9')

    const started = await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.png'],
      options: { format: 'jpg' },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'image_convert',
      ['/home/you/photo.png'],
      { format: 'jpg' },
      null,
    )
    expect(started).toMatchObject({ id: '9', toolId: 'convert-images', origin: 'user' })
  })

  it('PDF-01: start_job sends pdf_merge for the merge screen', async () => {
    commands.start_job.mockResolvedValue('14')

    await createTauriApi(createMockApi()).start_job({
      toolId: 'merge-pdf',
      files: ['/home/you/annex.pdf', '/home/you/report.pdf'],
      options: { bookmarks: true },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'pdf_merge',
      ['/home/you/annex.pdf', '/home/you/report.pdf'],
      { bookmarks: true },
      null,
    )
  })

  it('PDF-03: start_job sends pdf_compress and the chosen level', async () => {
    commands.start_job.mockResolvedValue('15')

    await createTauriApi(createMockApi()).start_job({
      toolId: 'compress-pdf',
      files: ['/home/you/scan.pdf'],
      options: { level: 'strong' },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'pdf_compress',
      ['/home/you/scan.pdf'],
      { level: 'strong' },
      null,
    )
  })

  it('a tool with no engine operation is refused with unknown-tool without calling Rust', async () => {
    expect(TOOLS.every((candidate) => operationOf(candidate.tool.id) !== undefined)).toBe(true)

    const refused = await createTauriApi(createMockApi()).start_job({
      toolId: 'no-such-tool',
      files: ['/home/you/report.pdf'],
    })

    expect(commands.start_job).not.toHaveBeenCalled()
    expect(refused.state).toBe('failed')
    expect(refused.error?.code).toBe('unknown-tool')
    expect(refused.items.map((item) => item.state)).toEqual(['failed'])
  })

  it('listed jobs take their origin from Rust and their screen id from the catalog', async () => {
    commands.list_jobs.mockResolvedValue([
      {
        id: '10',
        tool_id: 'image_convert',
        origin: 'assistant',
        state: 'running',
        skipped: 0,
        items: [{ path: '/home/you/photo.png', size: 1_000, state: { state: 'running' }, outputs: [] }],
      },
      {
        id: '11',
        tool_id: 'test_wait',
        origin: 'user',
        state: 'queued',
        skipped: 0,
        items: [{ path: '/home/you/report.pdf', size: 1_000, state: { state: 'queued' }, outputs: [] }],
      },
    ] satisfies EngineJob[])

    const listed = await createTauriApi(createMockApi()).list_jobs()

    expect(listed.map((job) => job.toolId)).toEqual(['convert-images', 'test_wait'])
    expect(listed.map((job) => job.origin)).toEqual(['assistant', 'user'])
  })
})

describe('START-04: file drags come from the native drag-and-drop event', () => {
  it('file drags come from the native drag-and-drop event with real paths', async () => {
    let onDrag: ((event: { payload: DragDropEvent }) => void) | undefined
    const unlisten = vi.fn()
    webview.onDragDropEvent.mockImplementation((handler) => {
      onDrag = handler
      return Promise.resolve(unlisten)
    })
    const api = createTauriApi(createMockApi())
    const received: FileDragEvent[] = []
    const off = api.subscribe('file-drag', (event) => received.push(event))

    const position = new PhysicalPosition(10, 20)
    onDrag?.({ payload: { type: 'enter', paths: ['C:\\a.pdf'], position } })
    onDrag?.({ payload: { type: 'over', position } })
    onDrag?.({ payload: { type: 'drop', paths: ['C:\\a.pdf', 'D:\\b.png'], position } })
    onDrag?.({ payload: { type: 'leave' } })

    expect(received).toEqual([
      { type: 'enter' },
      { type: 'drop', paths: ['C:\\a.pdf', 'D:\\b.png'] },
      { type: 'leave' },
    ])

    off()
    await vi.waitFor(() => {
      expect(unlisten).toHaveBeenCalledOnce()
    })
  })
})

describe('JOB-03: a finished job opens its result inside Tauri', () => {
  it('reveal_in_folder calls the Rust command', async () => {
    commands.reveal_in_folder.mockResolvedValue(null)

    await createTauriApi(createMockApi()).reveal_in_folder('/home/you/report-result.pdf')

    expect(commands.reveal_in_folder).toHaveBeenCalledWith('/home/you/report-result.pdf')
  })
})

describe('JOB-06: retry the failed items through Rust', () => {
  it('retry_items calls the Rust command and lists the new job', async () => {
    commands.list_jobs.mockResolvedValue([
      {
        id: 'batch',
        tool_id: 'image_convert',
        origin: 'user',
        state: 'done',
        skipped: 1,
        items: [
          {
            path: '/photos/IMG_4031.HEIC',
            size: 1_000,
            state: { state: 'failed', error: { code: 'file-damaged', args: {} } },
            outputs: [],
          },
          {
            path: '/photos/IMG_4020.HEIC',
            size: 1_000,
            state: { state: 'done' },
            outputs: [],
          },
        ],
      },
    ] satisfies EngineJob[])
    commands.retry_items.mockResolvedValue('retried')

    const api = createTauriApi(createMockApi())
    await api.list_jobs()
    const retried = await api.retry_items('batch', ['/photos/IMG_4031.HEIC'])

    expect(commands.retry_items).toHaveBeenCalledWith('batch', ['/photos/IMG_4031.HEIC'])
    expect(retried).toMatchObject({
      id: 'retried',
      toolId: 'convert-images',
      state: 'queued',
      origin: 'user',
    })
    expect(retried.items.map((item) => item.path)).toEqual(['/photos/IMG_4031.HEIC'])
  })
})

describe('JOB-04: the tool screen chooses where results go', () => {
  it('pick_files and pick_folder call the Rust commands', async () => {
    commands.pick_files.mockResolvedValue(['/home/you/report.pdf'])
    commands.pick_folder.mockResolvedValue('/home/you/Results')

    const api = createTauriApi(createMockApi())

    expect(await api.pick_files()).toEqual(['/home/you/report.pdf'])
    expect(await api.pick_folder()).toBe('/home/you/Results')
    expect(commands.pick_files).toHaveBeenCalledOnce()
    expect(commands.pick_folder).toHaveBeenCalledOnce()
  })

  it('start_job passes the folder chosen on the tool screen', async () => {
    commands.start_job.mockResolvedValue('12')

    await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.png'],
      options: {},
      outputFolder: '/home/you/Results',
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'image_convert',
      ['/home/you/photo.png'],
      {},
      '/home/you/Results',
    )
  })
})

describe('JOB-09: the storage commands go through Rust', () => {
  it('storage commands call Rust', async () => {
    const usage: StorageUsage = {
      categories: [
        { id: 'components', bytes: 74_000_000, removable: true },
        { id: 'temporary', bytes: 41_000_000, removable: true },
        { id: 'logs', bytes: 16_000_000, removable: true },
        { id: 'job-history', bytes: 7_000_000, removable: true },
        { id: 'assistant-activity', bytes: 5_000_000, removable: true },
        { id: 'essential', bytes: 169_000_000, removable: false },
      ],
    }
    const cleared: StorageUsage = {
      categories: usage.categories.map((category) =>
        category.id === 'temporary' ? { ...category, bytes: 0 } : category,
      ),
    }
    const freed: StorageUsage = {
      categories: usage.categories.map((category) =>
        category.removable ? { ...category, bytes: 0 } : category,
      ),
    }
    commands.get_storage_usage.mockResolvedValue(usage)
    commands.clear_storage.mockResolvedValue(cleared)
    commands.free_up_space.mockResolvedValue(freed)

    const api = createTauriApi(createMockApi())

    expect(await api.get_storage_usage()).toEqual(usage)
    expect(await api.clear_storage('temporary')).toEqual(cleared)
    expect(await api.free_up_space()).toEqual(freed)

    expect(commands.get_storage_usage).toHaveBeenCalledOnce()
    expect(commands.clear_storage).toHaveBeenCalledWith('temporary')
    expect(commands.free_up_space).toHaveBeenCalledOnce()
  })
})

describe('the mock keeps answering everything the backend does not do yet', () => {
  it('opens a project page through the backend, which accepts only the project addresses', async () => {
    const api = createTauriApi(createMockApi())
    commands.open_project_page.mockResolvedValue(null)

    await api.open_external('https://github.com/ramzy-iam/socle-tools/releases/latest')
    expect(commands.open_project_page).toHaveBeenCalledWith(
      'https://github.com/ramzy-iam/socle-tools/releases/latest',
    )
  })

  it('is the api in the browser and the Tauri api inside the app', () => {
    expect(createApi()).toBe(mockApi)

    Object.defineProperty(globalThis, 'isTauri', { configurable: true, value: true })
    try {
      expect(createApi()).not.toBe(mockApi)
    } finally {
      Reflect.deleteProperty(globalThis, 'isTauri')
    }
  })
})

const COMMAND_CALL = /\bcommands\.([A-Za-z_]\w*)/g

function commandsCalledByInterface(dir: string): string[] {
  const called = new Set<string>()
  for (const path of interfaceFiles(dir)) {
    for (const match of readFileSync(path, 'utf8').matchAll(COMMAND_CALL)) {
      called.add(match[1])
    }
  }
  return [...called].sort()
}

function interfaceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return interfaceFiles(path)
    }
    const isSource = /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.')
    return isSource && entry.name !== 'bindings.ts' ? [path] : []
  })
}
