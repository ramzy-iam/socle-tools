import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import type {
  ClassifiedFile_Serialize,
  ConvertOptions,
  ConvertOptions_Serialize,
  Job as EngineJob,
  JobDone as EngineJobDone,
  JobFailed as EngineJobFailed,
  JobItemState as EngineJobItemState,
  JobProgress as EngineJobProgress,
  SettingsView_Serialize,
  ToolInfo,
} from '../bindings'
import type { JobItemStateEvent, JobProgressEvent } from './api'
import { createApi } from './api'
import { connectJobEvents, loadJobs } from './bridge'
import { createMockApi, mockApi } from './mock'
import { createTauriApi } from './tauri'
import { useJobsStore } from '../stores/jobs'

const { commands, events } = vi.hoisted(() => ({
  commands: {
    list_tools: vi.fn(),
    classify_files: vi.fn(),
    get_settings: vi.fn(),
    set_settings: vi.fn(),
    open_logs_folder: vi.fn(),
    start_job: vi.fn(),
    cancel_job: vi.fn(),
    list_jobs: vi.fn(),
  },
  events: {
    job_progress: { listen: vi.fn() },
    job_item_state: { listen: vi.fn() },
    job_done: { listen: vi.fn() },
    job_failed: { listen: vi.fn() },
  },
}))

vi.mock('../bindings', () => ({ commands, events }))

const USED_COMMANDS = [
  'list_tools',
  'classify_files',
  'get_settings',
  'set_settings',
  'open_logs_folder',
  'start_job',
  'cancel_job',
  'list_jobs',
] as const

beforeEach(() => {
  vi.resetAllMocks()
})

const SETTINGS_VIEW: SettingsView_Serialize = {
  schema_version: 1,
  language: 'fr',
  system_language: 'en',
  theme: 'dark',
  output_folder: null,
  welcome_seen: true,
  sidebar_collapsed: true,
}

describe('criterion 1: given a new command in Rust, when bindings are generated, then bindings.ts contains its typed function', () => {
  it('declares the commands as typed functions, and the Tauri api calls them', async () => {
    const { commands: generated } = await vi.importActual<typeof import('../bindings')>('../bindings')
    for (const name of USED_COMMANDS) {
      expect(generated[name]).toBeTypeOf('function')
    }

    commands.list_tools.mockResolvedValue([])
    commands.classify_files.mockResolvedValue([])
    commands.get_settings.mockResolvedValue(SETTINGS_VIEW)
    commands.set_settings.mockResolvedValue(SETTINGS_VIEW)
    commands.open_logs_folder.mockResolvedValue(null)
    commands.start_job.mockResolvedValue('7')
    commands.cancel_job.mockResolvedValue(null)
    commands.list_jobs.mockResolvedValue([])
    const api = createTauriApi(createMockApi())

    await api.list_tools()
    await api.classify_files(['/home/you/a.pdf'])
    await api.get_settings()
    await api.set_settings({ theme: 'dark' })
    await api.open_logs_folder()
    await api.start_job({ toolId: 'merge-pdf', files: ['/home/you/a.pdf'], options: {} })
    await api.cancel_job('7')
    await api.list_jobs()

    expect(commands.list_tools).toHaveBeenCalledOnce()
    expect(commands.classify_files).toHaveBeenCalledWith(['/home/you/a.pdf'])
    expect(commands.get_settings).toHaveBeenCalledOnce()
    expect(commands.set_settings).toHaveBeenCalledWith({ theme: 'dark' })
    expect(commands.open_logs_folder).toHaveBeenCalledOnce()
    expect(commands.start_job).toHaveBeenCalledWith('merge-pdf', ['/home/you/a.pdf'], {})
    expect(commands.cancel_job).toHaveBeenCalledWith('7')
    expect(commands.list_jobs).toHaveBeenCalledOnce()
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
  it('types the options struct with its fields', () => {
    const options: ConvertOptions_Serialize = { quality: 75, keep_metadata: false, format: 'jpeg' }

    expect(options.quality).toBe(75)
    expect(options.keep_metadata).toBe(false)
    expectTypeOf<ConvertOptions_Serialize>().toMatchTypeOf<ConvertOptions>()
  })
})

describe('the Tauri api translates what the engine sends', () => {
  it('maps the engine file kinds to the groups the screens use', async () => {
    const files: ClassifiedFile_Serialize[] = [
      { path: '/a.pdf', kind: 'pdf', error: null },
      { path: '/b.heic', kind: 'heic', error: null },
      { path: '/c.mov', kind: 'mov', error: null },
      { path: '/d.wav', kind: 'wav', error: null },
      { path: '/e.zip', kind: 'zip', error: null },
    ]
    commands.classify_files.mockResolvedValue(files)

    const classified = await createTauriApi(createMockApi()).classify_files(
      files.map((file) => file.path),
    )

    expect(classified.map((file) => file.kind)).toEqual(['pdf', 'image', 'video', 'audio', 'other'])
    expect(classified.map((file) => file.format)).toEqual(['pdf', 'heic', 'mov', 'wav', 'zip'])
    expect(classified.map((file) => file.path)).toEqual(files.map((file) => file.path))
  })

  it('gives the convert screen the concrete format the engine detected', async () => {
    commands.classify_files.mockResolvedValue([
      { path: '/photo.jpg', kind: 'heic', error: null } satisfies ClassifiedFile_Serialize,
    ])

    const [file] = await createTauriApi(createMockApi()).classify_files(['/photo.jpg'])

    expect(file).toMatchObject({ kind: 'image', format: 'heic' })
  })

  it('groups a file the engine could not read as other and keeps its error code', async () => {
    commands.classify_files.mockResolvedValue([
      { path: '/missing.pdf', kind: null, error: 'file-unreadable' } satisfies ClassifiedFile_Serialize,
    ])

    const [file] = await createTauriApi(createMockApi()).classify_files(['/missing.pdf'])

    expect(file.kind).toBe('other')
    expect(file.error).toBe('file-unreadable')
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
        state: 'queued',
        items: [{ path: '/a.pdf', state: { state: 'queued' }, outputs: [] }],
      },
      {
        id: '2',
        tool_id: 'convert-video',
        state: 'running',
        items: [{ path: '/b.mov', state: { state: 'running' }, outputs: [] }],
      },
      {
        id: '3',
        tool_id: 'download-video',
        state: 'done',
        items: [{ path: '/c.mp4', state: { state: 'done' }, outputs: [] }],
      },
      {
        id: '4',
        tool_id: 'test_wait',
        state: 'failed',
        items: [{ path: '/fail.pdf', state: { state: 'failed', code: 'test-wait-failed' }, outputs: [] }],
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
    expect(listed[3]?.items[0]?.error?.code).toBe('test-wait-failed')
    expect(listed[3]?.error?.code).toBe('test-wait-failed')
  })

  it('takes each output name, its sizes and whether the original was kept from list_jobs', async () => {
    commands.list_jobs.mockResolvedValue([
      {
        id: '8',
        tool_id: 'image_compress',
        state: 'done',
        items: [
          {
            path: '/home/you/photo.jpg',
            state: { state: 'done' },
            outputs: [
              {
                path: '/home/you/photo-compressed.jpg',
                input_size: 4_200_000,
                output_size: 1_100_000,
                kept_original: false,
                larger_than_original: false,
              },
            ],
          },
          {
            path: '/home/you/optimal.png',
            state: { state: 'done' },
            outputs: [
              {
                path: '/home/you/optimal-compressed.png',
                input_size: 352,
                output_size: 352,
                kept_original: true,
                larger_than_original: false,
              },
            ],
          },
          {
            path: '/home/you/tagged.jpg',
            state: { state: 'done' },
            outputs: [
              {
                path: '/home/you/tagged-compressed.jpg',
                input_size: 900,
                output_size: 1_000,
                kept_original: false,
                larger_than_original: true,
              },
            ],
          },
        ],
      },
    ] satisfies EngineJob[])

    const [job] = await createTauriApi(createMockApi()).list_jobs()

    expect(job?.items[0]).toMatchObject({
      output: '/home/you/photo-compressed.jpg',
      keptOriginal: false,
      largerThanOriginal: false,
      inputSize: 4_200_000,
      outputSize: 1_100_000,
    })
    expect(job?.items[1]).toMatchObject({
      output: '/home/you/optimal-compressed.png',
      keptOriginal: true,
      inputSize: 352,
      outputSize: 352,
    })
    expect(job?.items[2]).toMatchObject({
      keptOriginal: false,
      largerThanOriginal: true,
      inputSize: 900,
      outputSize: 1_000,
    })
  })

  it('criterion 2: given a running job, when it reports progress, then the named item receives it', () => {
    const listeners: ((event: { payload: EngineJobProgress }) => void)[] = []
    events.job_progress.listen.mockImplementation((callback) => {
      listeners.push(callback)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: JobProgressEvent[] = []
    const off = api.subscribe('job-progress', (event) => received.push(event))

    listeners[0]?.({ payload: { job_id: '7', item: 1, progress: { type: 'percent', value: 40 } } })
    listeners[0]?.({ payload: { job_id: '7', item: 1, progress: { type: 'unknown' } } })

    expect(received).toEqual([
      { jobId: '7', item: 1, progress: 40 },
      { jobId: '7', item: 1, progress: null },
    ])
    off()
  })

  it('criterion 3: given a running job, when it is cancelled, then the item state comes from its event', async () => {
    commands.cancel_job.mockResolvedValue(null)
    const listeners: ((event: { payload: EngineJobItemState }) => void)[] = []
    events.job_item_state.listen.mockImplementation((callback) => {
      listeners.push(callback)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: JobItemStateEvent[] = []
    api.subscribe('job-item-state', (event) => received.push(event))

    await api.cancel_job('7')
    listeners[0]?.({ payload: { job_id: '7', item: 0, state: { state: 'cancelled' } } })

    expect(commands.cancel_job).toHaveBeenCalledWith('7')
    expect(received).toEqual([{ jobId: '7', item: 0, state: 'cancelled', error: null }])
  })

  it('criterion 4: given a batch of 10 files where one fails, then 9 are done and 1 is failed with its code', async () => {
    useJobsStore.getState().setJobs([])
    const paths = Array.from({ length: 10 }, (_, index) => `/file-${index}.pdf`)
    const items = paths.map((path, index) => ({
      path,
      state:
        index === 4
          ? ({ state: 'failed', code: 'test-wait-failed' } as const)
          : ({ state: 'done' } as const),
      outputs: [],
    }))
    commands.start_job.mockResolvedValue('12')
    commands.list_jobs.mockResolvedValue([
      { id: '12', tool_id: 'test_wait', state: 'done', items },
    ] satisfies EngineJob[])
    const itemListeners: ((event: { payload: EngineJobItemState }) => void)[] = []
    const doneListeners: ((event: { payload: EngineJobDone }) => void)[] = []
    events.job_progress.listen.mockResolvedValue(() => {})
    events.job_failed.listen.mockResolvedValue(() => {})
    events.job_item_state.listen.mockImplementation((callback) => {
      itemListeners.push(callback)
      return Promise.resolve(() => {})
    })
    events.job_done.listen.mockImplementation((callback) => {
      doneListeners.push(callback)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const disconnect = connectJobEvents(api)

    useJobsStore.getState().addJob(await api.start_job({ toolId: 'test_wait', files: paths }))
    paths.forEach((_, index) => {
      itemListeners[0]?.({
        payload: {
          job_id: '12',
          item: index,
          state:
            index === 4
              ? { state: 'failed', code: 'test-wait-failed' }
              : { state: 'done' },
        },
      })
    })

    const midway = useJobsStore.getState().jobs[0]
    expect(midway?.items.filter((item) => item.state === 'done')).toHaveLength(9)
    expect(midway?.items[4]?.error?.code).toBe('test-wait-failed')

    doneListeners[0]?.({ payload: { job_id: '12' } })

    await vi.waitFor(() => {
      const job = useJobsStore.getState().jobs[0]
      expect(job?.state).toBe('done')
      expect(job?.items.filter((item) => item.state === 'done')).toHaveLength(9)
      expect(job?.items.filter((item) => item.state === 'failed')).toHaveLength(1)
      expect(job?.items[4]?.error?.code).toBe('test-wait-failed')
    })
    disconnect()
  })

  it('hands the queue a queued job as soon as start_job returns its id', async () => {
    commands.start_job.mockResolvedValue('7')
    const started = await createTauriApi(createMockApi()).start_job({
      toolId: 'download-video',
      files: ['https://example.com/watch'],
      options: { quality: '1080' },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'download-video',
      ['https://example.com/watch'],
      { quality: '1080' },
    )
    expect(started).toMatchObject({ id: '7', toolId: 'download-video', state: 'queued', origin: 'user' })
    expect(started.items.map((item) => item.state)).toEqual(['queued'])
  })

  it('turns a rejected start_job into a failed job the tool screen and the queue can show', async () => {
    commands.start_job.mockRejectedValue('options-invalid')
    const invalid = await createTauriApi(createMockApi()).start_job({
      toolId: 'compress-pdf',
      files: ['/home/you/report.pdf'],
    })

    expect(invalid.state).toBe('failed')
    expect(invalid.error?.code).toBe('options-invalid')
    expect(invalid.items.map((item) => item.state)).toEqual(['failed'])

    commands.start_job.mockRejectedValue('file-kind-not-accepted')
    const wrongKind = await createTauriApi(createMockApi()).start_job({
      toolId: 'merge-pdf',
      files: ['/home/you/photo.heic'],
    })

    expect(wrongKind.state).toBe('failed')
    expect(wrongKind.error).toEqual({
      code: 'file-kind-not-accepted',
      args: { name: 'photo.heic' },
    })
    expect(wrongKind.items[0]?.error?.code).toBe('file-kind-not-accepted')
  })

  it('keeps the createdAt of a job the adapter did not start stable across list_jobs', async () => {
    commands.list_jobs.mockResolvedValue([
      { id: '5', tool_id: 'merge-pdf', state: 'queued', items: [] },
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
        items: [
          {
            path: '/home/you/report.pdf',
            state: 'running',
            progress: 80,
            output: '/home/you/report-result.pdf',
            keptOriginal: false,
            largerThanOriginal: false,
            inputSize: 4_900_000,
            outputSize: 1_200_000,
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
        state: 'done',
        items: [{ path: '/home/you/report.pdf', state: { state: 'done' }, outputs: [] }],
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
    const listeners: ((event: { payload: EngineJobFailed }) => void)[] = []
    events.job_failed.listen.mockImplementation((callback) => {
      listeners.push(callback)
      return Promise.resolve(() => {})
    })
    const api = createTauriApi(createMockApi())
    const received: { jobId: string; error: unknown }[] = []
    api.subscribe('job-failed', (event) => received.push(event))

    listeners[0]?.({ payload: { job_id: '9' } })

    expect(received).toEqual([{ jobId: '9', error: null }])
  })
})

describe('IMG-01: the convert screen starts the real operation inside the app', () => {
  it('sends the engine its operation id and keeps the screen id for the queue', async () => {
    commands.start_job.mockResolvedValue('7')

    const started = await createTauriApi(createMockApi()).start_job({
      toolId: 'convert-images',
      files: ['/home/you/photo.jpg'],
      options: { format: 'jpg', quality: 85, background: '#ffffff', keep_metadata: false },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'image_convert',
      ['/home/you/photo.jpg'],
      { format: 'jpg', quality: 85, background: '#ffffff', keep_metadata: false },
    )
    expect(started.toolId).toBe('convert-images')
  })

  it('shows a job the engine queued under its operation id as the convert screen', async () => {
    commands.list_jobs.mockResolvedValue([
      { id: '9', tool_id: 'image_convert', state: 'done', items: [] },
    ] satisfies EngineJob[])

    const [job] = await createTauriApi(createMockApi()).list_jobs()

    expect(job?.toolId).toBe('convert-images')
  })

  it('sends the engine the operation ids of the compress and resize screens', async () => {
    commands.start_job.mockResolvedValue('11')
    const api = createTauriApi(createMockApi())

    const compress = await api.start_job({
      toolId: 'compress-images',
      files: ['/home/you/photo.jpg'],
      options: { level: 'recommended', lossy_png: false, keep_metadata: false },
    })
    const resize = await api.start_job({
      toolId: 'resize-images',
      files: ['/home/you/photo.jpg'],
      options: { mode: 'longest-side', value: 1920 },
    })

    expect(commands.start_job).toHaveBeenCalledWith(
      'image_compress',
      ['/home/you/photo.jpg'],
      { level: 'recommended', lossy_png: false, keep_metadata: false },
    )
    expect(commands.start_job).toHaveBeenCalledWith(
      'image_resize',
      ['/home/you/photo.jpg'],
      { mode: 'longest-side', value: 1920 },
    )
    expect([compress.toolId, resize.toolId]).toEqual(['compress-images', 'resize-images'])
  })

  it('shows jobs the engine queued under the compress and resize operations as their screens', async () => {
    commands.list_jobs.mockResolvedValue([
      { id: '12', tool_id: 'image_compress', state: 'done', items: [] },
      { id: '13', tool_id: 'image_resize', state: 'done', items: [] },
    ] satisfies EngineJob[])

    const jobs = await createTauriApi(createMockApi()).list_jobs()

    expect(jobs.map((job) => job.toolId)).toEqual(['compress-images', 'resize-images'])
  })
})

describe('the mock keeps answering everything the backend does not do yet', () => {
  it('reaches the mock for a command the backend does not have', async () => {
    const api = createTauriApi(createMockApi())
    commands.list_tools.mockClear()

    expect(await api.pick_folder()).toBeNull()
    expect(commands.list_tools).not.toHaveBeenCalled()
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
