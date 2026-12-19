import type {
  AppApi,
  AppEvents,
  AppUpdate,
  ClassifiedFile,
  DownloadQuality,
  FileDragEvent,
  Job,
  JsRuntimeStatus,
  LinkAnalysis,
  Settings,
  SettingsChanges,
  StartJobInput,
  StorageCategory,
  StorageCategoryId,
  StorageUsage,
  ToolDescriptor,
} from './api'
import { COMPRESSING_TOOL_IDS } from '../catalog'
import { fileName } from '../file-drop'
import { kindOfPath } from '../file-kind'

const MOCK_TOOLS: ToolDescriptor[] = [
  { id: 'merge-pdf', accepts: ['pdf'] },
  { id: 'split-pdf', accepts: ['pdf'] },
  { id: 'compress-pdf', accepts: ['pdf'] },
  { id: 'pdf-images', accepts: ['pdf'] },
  { id: 'images-pdf', accepts: ['image'] },
  { id: 'convert-images', accepts: ['image'] },
  { id: 'compress-images', accepts: ['image'] },
  { id: 'resize-images', accepts: ['image'] },
  { id: 'convert-video', accepts: ['video'] },
  { id: 'compress-video', accepts: ['video'] },
  { id: 'extract-audio', accepts: ['video'] },
  { id: 'convert-audio', accepts: ['audio'] },
  { id: 'download-video', accepts: ['other'] },
]

const COMBINED_OUTPUT: Partial<Record<string, string>> = {
  'merge-pdf': '-merged.pdf',
  'images-pdf': '-document.pdf',
}

const MOCK_SAMPLES: Omit<ClassifiedFile, 'error' | 'format'>[] = [
  { path: '/home/you/Documents/report-2026.pdf', kind: 'pdf', pages: 20, bytes: 4_900_000 },
  { path: '/home/you/Documents/scan-contract.pdf', kind: 'pdf', pages: 12, bytes: 18_400_000 },
  { path: '/home/you/Documents/annex.pdf', kind: 'pdf', pages: 3, bytes: 1_300_000 },
  { path: '/home/you/Pictures/IMG_4012.HEIC', kind: 'image', width: 4032, height: 3024, bytes: 2_100_000 },
  { path: '/home/you/Pictures/IMG_4013.HEIC', kind: 'image', width: 4032, height: 3024, bytes: 2_300_000 },
  { path: '/home/you/Pictures/IMG_4015.HEIC', kind: 'image', width: 3024, height: 4032, bytes: 1_900_000 },
  { path: '/home/you/Pictures/beach.jpg', kind: 'image', width: 4032, height: 3024, bytes: 5_200_000 },
  { path: '/home/you/Pictures/logo.png', kind: 'image', width: 1200, height: 1200, bytes: 840_000 },
  { path: '/home/you/Pictures/page-1.jpg', kind: 'image', width: 2480, height: 3508, bytes: 1_200_000 },
  { path: '/home/you/Pictures/page-2.jpg', kind: 'image', width: 2480, height: 3508, bytes: 1_100_000 },
  { path: '/home/you/Pictures/forest.avif', kind: 'image', width: 2400, height: 1600, bytes: 620_000 },
  { path: '/home/you/Videos/clip.mov', kind: 'video', width: 1920, height: 1080, bytes: 21_000_000 },
  {
    path: '/home/you/Videos/holiday-video.mov',
    kind: 'video',
    width: 1920,
    height: 1080,
    bytes: 1_400_000_000,
  },
  { path: '/home/you/Videos/interview.mp4', kind: 'video', width: 1280, height: 720, bytes: 24_000_000 },
  { path: '/home/you/Videos/episode.mp3', kind: 'audio', bytes: 5_000_000 },
  { path: '/home/you/Music/song.wav', kind: 'audio', bytes: 21_000_000 },
  { path: '/home/you/Music/album.flac', kind: 'audio', bytes: 28_000_000 },
  { path: '/home/you/Music/jingle.aac', kind: 'audio', bytes: 1_800_000 },
  { path: '/home/you/Music/voice.ogg', kind: 'audio', bytes: 2_400_000 },
  { path: '/home/you/Music/podcast.m4a', kind: 'audio', bytes: 6_300_000 },
]

const FAILING_PATHS: { pattern: RegExp; code: string }[] = [
  { pattern: /protected|encrypted/i, code: 'pdf-encrypted' },
  { pattern: /damaged/i, code: 'file-damaged' },
]

// Lets the browser demo show the "already as small as it can be" case on demand.
const ALREADY_SMALL_PATTERN = /already-small/i

const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  language: null,
  systemLanguage: null,
  sidebarCollapsed: false,
  outputFolder: null,
  welcomeSeen: false,
  downloadReminderSeen: false,
  dismissedUpdateVersion: null,
}

const DOWNLOAD_SITES: Record<string, string> = {
  'youtube.com': 'YouTube',
  'youtu.be': 'YouTube',
  'tiktok.com': 'TikTok',
  'instagram.com': 'Instagram',
  'facebook.com': 'Facebook',
  'fb.watch': 'Facebook',
  'x.com': 'X',
  'twitter.com': 'X',
  'vimeo.com': 'Vimeo',
}

const MOCK_QUALITIES: DownloadQuality[] = [
  { id: '2160', height: 2160, format: 'mp4', sizeBytes: 1_900_000_000 },
  { id: '1440', height: 1440, format: 'mp4', sizeBytes: 880_000_000 },
  { id: '1080', height: 1080, format: 'mp4', sizeBytes: 310_000_000 },
  { id: '720', height: 720, format: 'mp4', sizeBytes: 150_000_000 },
  { id: '480', height: 480, format: 'mp4', sizeBytes: 72_000_000 },
  { id: 'audio-only', height: null, format: 'mp3', sizeBytes: 5_000_000 },
]

export interface MockJsRuntimeOptions {
  /** Makes the next analyses report a site that needs the extra part; defaults to true. */
  needed?: boolean
  /** The code the next install rejects with; null lets it succeed. */
  failure?: string | null
  /** Number of progress steps before the install settles. */
  steps?: number
  /** Time between two progress steps. */
  stepMs?: number
}

export interface MockAppUpdateOptions {
  /** The code `download_app_update` rejects with; absent lets it succeed. */
  failure?: string | null
  /** Number of progress steps before the download settles. */
  steps?: number
  /** Time between two progress steps. */
  stepMs?: number
  /** The update `check_app_update` returns; null reports the latest version. */
  update?: AppUpdate | null
}

export interface MockApi extends AppApi {
  /** Stands in for the native drag-and-drop event in the browser and in the tests. */
  simulateFileDrag(event: FileDragEvent): void
  /** Makes the extra part some sites need behave as a test or the browser demo asks. */
  simulateJsRuntime(options?: MockJsRuntimeOptions): void
  /** Makes the app update behave as a test or the browser demo asks. */
  simulateAppUpdate(options?: MockAppUpdateOptions): void
  reset(): void
}

const MEGABYTE = 1_000_000

const MOCK_APP_VERSION = '0.1.0'

const MOCK_DOWNLOAD_SUPPORT_VERSION = '2026.12.01'

const MOCK_SYSTEM = 'windows x86_64'

const MOCK_RECENT_LOGS = 'line 1\nline 2\nline 3'

const JS_RUNTIME_VERSION = '2.9.8'

const MOCK_APP_UPDATE: AppUpdate = {
  version: '0.2.0',
  notes: 'Faster PDF compression and a clearer queue.',
  sizeBytes: 24_000_000,
  installable: true,
}

const DEFAULT_JS_RUNTIME: JsRuntimeStatus = {
  installedVersion: null,
  downloadBytes: 42_900_000,
  installedBytes: 98_100_000,
}

const DEFAULT_STORAGE: StorageCategory[] = [
  { id: 'components', bytes: 74 * MEGABYTE, removable: true },
  { id: 'temporary', bytes: 41 * MEGABYTE, removable: true },
  { id: 'logs', bytes: 16 * MEGABYTE, removable: true },
  { id: 'job-history', bytes: 7 * MEGABYTE, removable: true },
  { id: 'essential', bytes: 169 * MEGABYTE, removable: false },
]

export interface MockOptions {
  /** Time between two progress steps. */
  stepMs?: number
  /** Number of progress steps before a job settles. */
  steps?: number
}

export function createMockApi(options: MockOptions = {}): MockApi {
  const stepMs = options.stepMs ?? 200
  const steps = Math.max(1, options.steps ?? 15)
  let settings: Settings = { ...DEFAULT_SETTINGS }
  let storage: StorageCategory[] = DEFAULT_STORAGE.map((category) => ({ ...category }))
  let jobCount = 0
  const jobs = new Map<string, Job>()
  let fileDragDepth = 0
  let stopDomDrag: (() => void) | null = null
  let jsRuntime: JsRuntimeStatus = { ...DEFAULT_JS_RUNTIME }
  let jsRuntimeNeeded = false
  let jsRuntimeFailure: string | null = null
  let jsRuntimeSteps = 5
  let jsRuntimeStepMs = 120
  let jsRuntimeCancelled = false
  let appUpdate: AppUpdate | null = null
  let appUpdateFailure: string | null = null
  let appUpdateSteps = 5
  let appUpdateStepMs = 120

  const listeners: { [K in keyof AppEvents]: Set<(payload: AppEvents[K]) => void> } = {
    'job-progress': new Set(),
    'job-item-state': new Set(),
    'job-done': new Set(),
    'job-failed': new Set(),
    'files-opened': new Set(),
    'file-drag': new Set(),
    'js-runtime-progress': new Set(),
    'app-update-progress': new Set(),
    'app-update-available': new Set(),
  }

  function emit<K extends keyof AppEvents>(event: K, payload: AppEvents[K]): void {
    listeners[event].forEach((handler) => {
      handler(payload)
    })
  }

  // In a browser there is no native drag-and-drop event: the DOM ones stand in, with
  // names only (the browser gives the interface no paths).
  function startDomFileDrag(): void {
    if (stopDomDrag) {
      return
    }
    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return
      }
      fileDragDepth += 1
      emit('file-drag', { type: 'enter' })
    }
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return
      }
      fileDragDepth = Math.max(0, fileDragDepth - 1)
      if (fileDragDepth === 0) {
        emit('file-drag', { type: 'leave' })
      }
    }
    const onDragOver = (event: DragEvent) => {
      if (hasFiles(event)) {
        event.preventDefault()
      }
    }
    const onDrop = (event: DragEvent) => {
      const transfer = event.dataTransfer
      if (!transfer || !hasFiles(event)) {
        return
      }
      event.preventDefault()
      fileDragDepth = 0
      emit('file-drag', {
        type: 'drop',
        paths: Array.from(transfer.files, (file) => file.name),
      })
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    stopDomDrag = () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }

  function stopDomFileDrag(): void {
    stopDomDrag?.()
    stopDomDrag = null
    fileDragDepth = 0
  }

  function emitItemState(job: Job, index: number, item: Job['items'][number]): void {
    emit('job-item-state', {
      jobId: job.id,
      item: index,
      state: item.state,
      error: item.error,
      notice: item.notice,
    })
  }

  // A combining tool writes one file from its items: one output on the first item, and
  // every item shares the same failure, as the engine does (PDF-01, PDF-05).
  function settleCombined(job: Job, suffix: string): void {
    const failed = job.items
      .map((item) => ({ item, failure: FAILING_PATHS.find((entry) => entry.pattern.test(item.path)) }))
      .find((entry) => entry.failure !== undefined)

    if (failed?.failure) {
      const error = { code: failed.failure.code, args: { name: fileName(failed.item.path) } }
      job.items.forEach((item, index) => {
        item.state = 'failed'
        item.progress = null
        item.speed = null
        item.eta = null
        item.finishing = false
        item.outputSize = null
        item.error = error
        emitItemState(job, index, item)
      })
      job.state = 'failed'
      job.error = error
      emit('job-failed', { jobId: job.id, error })
      return
    }

    const [first] = job.items
    if (!first) {
      job.state = 'failed'
      job.error = { code: 'job-failed', args: {} }
      emit('job-failed', { jobId: job.id, error: job.error })
      return
    }

    first.output = `${first.path.replace(/\.[^.\\/]+$/, '')}${suffix}`
    first.outputSize = job.items.reduce((total, item) => total + (item.inputSize ?? 0), 0)
    first.outputs = [{ path: first.output, size: first.outputSize, keptOriginal: false }]
    job.items.forEach((item, index) => {
      item.state = 'done'
      item.progress = 100
      item.speed = null
      item.eta = null
      item.finishing = false
      emitItemState(job, index, item)
    })
    job.state = 'done'
    job.skipped = 0
    emit('job-done', { jobId: job.id, skipped: 0 })
  }

  function settle(job: Job): void {
    const combinedSuffix = COMBINED_OUTPUT[job.toolId]
    if (combinedSuffix) {
      settleCombined(job, combinedSuffix)
      return
    }
    job.items.forEach((item, index) => {
      const failure = FAILING_PATHS.find((entry) => entry.pattern.test(item.path))
      if (failure) {
        item.state = 'failed'
        item.progress = null
        item.speed = null
        item.eta = null
        item.finishing = false
        item.outputSize = null
        item.error = { code: failure.code, args: { name: fileName(item.path) } }
        emitItemState(job, index, item)
        return
      }
      if (job.toolId === 'compress-pdf' && ALREADY_SMALL_PATTERN.test(item.path)) {
        item.state = 'done'
        item.progress = 100
        item.output = null
        item.outputSize = null
        item.outputs = []
        item.notice = { code: 'not-smaller', args: { name: fileName(item.path) } }
        emitItemState(job, index, item)
        return
      }
      item.state = 'done'
      item.progress = 100
      item.speed = null
      item.eta = null
      item.finishing = false
      item.output = `${item.path.replace(/\.[^.\\/]+$/, '')}-result${extensionOf(item.path)}`
      item.outputSize = COMPRESSING_TOOL_IDS.has(job.toolId)
        ? Math.round((item.inputSize ?? 0) * 0.25)
        : item.inputSize
      item.outputs = [{ path: item.output, size: item.outputSize, keptOriginal: false }]
      emitItemState(job, index, item)
    })

    if (!job.items.some((item) => item.state === 'done')) {
      job.state = 'failed'
      job.skipped = 0
      job.error = job.items[0]?.error ?? { code: 'job-failed', args: {} }
      emit('job-failed', { jobId: job.id, error: job.error })
      return
    }

    const skipped = job.items.filter((item) => item.state === 'failed').length
    job.state = 'done'
    job.skipped = skipped
    emit('job-done', { jobId: job.id, skipped })
  }

  async function run(job: Job): Promise<void> {
    job.state = 'running'
    for (const item of job.items) {
      item.state = 'running'
    }

    if (job.toolId === 'download-video') {
      await runDownload(job)
    } else {
      for (let step = 1; step <= steps; step += 1) {
        await sleep(stepMs)
        if (isCancelled(job)) {
          return
        }
        const progress = Math.round((step / steps) * 100)
        job.items.forEach((item, index) => {
          if (item.state === 'running') {
            item.progress = progress
            emit('job-progress', {
              jobId: job.id,
              item: index,
              progress,
              speed: null,
              eta: null,
              finishing: false,
            })
          }
        })
      }
    }

    settle(job)
  }

  // A download reports its percentage, speed and time left, then finishes while the pieces are
  // put together (DL-09).
  async function runDownload(job: Job): Promise<void> {
    const speed = 2_100_000
    for (let step = 1; step <= steps; step += 1) {
      await sleep(stepMs)
      if (isCancelled(job)) {
        return
      }
      const progress = Math.min(99, Math.round((step / steps) * 100))
      const eta = Math.max(0, Math.round(((steps - step) * stepMs) / 1000))
      job.items.forEach((item, index) => {
        if (item.state === 'running') {
          item.progress = progress
          item.speed = speed
          item.eta = eta
          emit('job-progress', {
            jobId: job.id,
            item: index,
            progress,
            speed,
            eta,
            finishing: false,
          })
        }
      })
    }
    await sleep(stepMs)
    if (isCancelled(job)) {
      return
    }
    job.items.forEach((item, index) => {
      if (item.state === 'running') {
        item.progress = null
        item.speed = null
        item.eta = null
        item.finishing = true
        emit('job-progress', {
          jobId: job.id,
          item: index,
          progress: null,
          speed: null,
          eta: null,
          finishing: true,
        })
      }
    })
  }

  function startJob(input: StartJobInput): Job {
    jobCount += 1
    const download = input.toolId === 'download-video'
    const job: Job = {
      id: `mock-job-${jobCount}`,
      toolId: input.toolId,
      state: 'queued',
      origin: input.origin ?? 'user',
      skipped: 0,
      createdAt: new Date().toISOString(),
      error: null,
      items: input.files.map((path) => ({
        path,
        state: 'queued',
        progress: download ? null : 0,
        speed: null,
        eta: null,
        finishing: false,
        output: null,
        outputs: [],
        keptOriginal: false,
        largerThanOriginal: false,
        inputSize: estimatedSize(path),
        outputSize: null,
        notice: null,
        error: null,
      })),
    }
    jobs.set(job.id, job)
    void run(job)
    return clone(job)
  }

  function storageUsage(): StorageUsage {
    return { categories: storage.map((category) => ({ ...category })) }
  }

  return {
    list_tools() {
      return Promise.resolve(MOCK_TOOLS.map((tool) => ({ ...tool, accepts: [...tool.accepts] })))
    },

    app_version(): Promise<string> {
      return Promise.resolve(MOCK_APP_VERSION)
    },

    system_info(): Promise<string> {
      return Promise.resolve(MOCK_SYSTEM)
    },

    download_support_version(): Promise<string> {
      return Promise.resolve(MOCK_DOWNLOAD_SUPPORT_VERSION)
    },

    // The browser preview reads the clipboard itself; the app reads it in Rust.
    async read_clipboard_text(): Promise<string> {
      try {
        return await navigator.clipboard.readText()
      } catch {
        throw 'clipboard-unreadable'
      }
    },

    classify_files(paths: string[]): Promise<ClassifiedFile[]> {
      return Promise.resolve(
        paths.map((path) => {
          const format = formatOf(path)
          const sample = MOCK_SAMPLES.find((entry) => entry.path === path)
          if (sample) {
            return { ...sample, format, error: null }
          }
          return {
            path,
            kind: kindOfPath(path),
            format,
            error: null,
          }
        }),
      )
    },

    count_pdf_pages(path: string): Promise<number> {
      const sample = MOCK_SAMPLES.find((entry) => entry.path === path)
      return Promise.resolve(sample?.pages ?? 1)
    },

    analyze_link(url: string): Promise<LinkAnalysis> {
      if (jsRuntimeNeeded && jsRuntime.installedVersion === null) {
        return Promise.resolve({ ok: false, error: { code: 'js-runtime-needed', args: {} } })
      }
      return Promise.resolve(analyzeMockLink(url))
    },

    get_js_runtime(): Promise<JsRuntimeStatus> {
      return Promise.resolve({ ...jsRuntime })
    },

    async install_js_runtime(): Promise<JsRuntimeStatus> {
      jsRuntimeCancelled = false
      if (jsRuntimeFailure) {
        throw jsRuntimeFailure
      }
      for (let step = 1; step <= jsRuntimeSteps; step += 1) {
        await sleep(jsRuntimeStepMs)
        if (jsRuntimeCancelled) {
          jsRuntimeCancelled = false
          throw 'cancelled'
        }
        emit('js-runtime-progress', {
          receivedBytes: Math.round((jsRuntime.downloadBytes * step) / jsRuntimeSteps),
          totalBytes: jsRuntime.downloadBytes,
        })
      }
      jsRuntime = { ...jsRuntime, installedVersion: JS_RUNTIME_VERSION }
      jsRuntimeNeeded = false
      return { ...jsRuntime }
    },

    cancel_js_runtime_install(): Promise<void> {
      jsRuntimeCancelled = true
      return Promise.resolve()
    },

    check_app_update(): Promise<AppUpdate | null> {
      return Promise.resolve(appUpdate ? { ...appUpdate } : null)
    },

    async download_app_update(): Promise<void> {
      if (appUpdateFailure) {
        throw appUpdateFailure
      }
      const totalBytes = appUpdate?.sizeBytes ?? 0
      for (let step = 1; step <= appUpdateSteps; step += 1) {
        await sleep(appUpdateStepMs)
        emit('app-update-progress', {
          receivedBytes: Math.round((totalBytes * step) / appUpdateSteps),
          totalBytes,
        })
      }
    },

    install_app_update(): Promise<void> {
      return Promise.resolve()
    },

    start_job(input: StartJobInput): Promise<Job> {
      return Promise.resolve(startJob(input))
    },

    cancel_job(jobId: string): Promise<void> {
      const job = jobs.get(jobId)
      if (!job || job.state === 'done' || job.state === 'failed' || job.state === 'cancelled') {
        return Promise.resolve()
      }
      // ARCHITECTURE §7.3 has no cancel event: the interface marks the job cancelled,
      // and each item reports its final state like the engine does.
      job.state = 'cancelled'
      job.items.forEach((item, index) => {
        if (item.state === 'queued' || item.state === 'running') {
          item.state = 'cancelled'
          item.progress = null
          item.speed = null
          item.eta = null
          item.finishing = false
          emitItemState(job, index, item)
        }
      })
      return Promise.resolve()
    },

    remove_job(jobId: string): Promise<void> {
      const job = jobs.get(jobId)
      if (!job) {
        return Promise.reject('job-unknown')
      }
      if (job.state === 'queued' || job.state === 'running') {
        return Promise.reject('job-not-finished')
      }
      jobs.delete(jobId)
      return Promise.resolve()
    },

    retry_items(jobId: string, paths: string[]): Promise<Job> {
      const source = jobs.get(jobId)
      const files = source?.items.filter((item) => paths.includes(item.path)).map((item) => item.path) ?? []
      if (!source || files.length === 0) {
        return Promise.reject(new Error(`No failed item to retry in job ${jobId}`))
      }
      return Promise.resolve(startJob({ toolId: source.toolId, files, origin: source.origin }))
    },

    clear_finished(): Promise<void> {
      for (const [id, job] of jobs) {
        if (job.state === 'done' || job.state === 'failed' || job.state === 'cancelled') {
          jobs.delete(id)
        }
      }
      return Promise.resolve()
    },

    list_jobs(): Promise<Job[]> {
      return Promise.resolve([...jobs.values()].map(clone))
    },

    get_settings(): Promise<Settings> {
      return Promise.resolve({ ...settings })
    },

    set_settings(changes: SettingsChanges): Promise<Settings> {
      settings = { ...settings, ...changes }
      return Promise.resolve({ ...settings })
    },

    get_storage_usage(): Promise<StorageUsage> {
      return Promise.resolve(storageUsage())
    },

    clear_storage(category: StorageCategoryId): Promise<StorageUsage> {
      storage = storage.map((entry) =>
        entry.id === category && entry.removable ? { ...entry, bytes: 0 } : entry,
      )
      return Promise.resolve(storageUsage())
    },

    free_up_space(): Promise<StorageUsage> {
      storage = storage.map((entry) => (entry.removable ? { ...entry, bytes: 0 } : entry))
      return Promise.resolve(storageUsage())
    },

    // The mock has no logs folder to open; the Tauri api calls the real command.
    open_logs_folder(): Promise<void> {
      return Promise.resolve()
    },

    recent_logs(): Promise<string> {
      return Promise.resolve(MOCK_RECENT_LOGS)
    },

    open_third_party_licenses(): Promise<void> {
      return Promise.resolve()
    },

    // The mock cannot open a system dialog or a file manager; it hands the screens a
    // fixed set of samples so they can be tried, and FND-06 wires the real ones.
    pick_files(): Promise<string[]> {
      return Promise.resolve(MOCK_SAMPLES.map((entry) => entry.path))
    },

    pick_folder(): Promise<string | null> {
      return Promise.resolve(null)
    },

    reveal_in_folder(): Promise<void> {
      return Promise.resolve()
    },

    simulateFileDrag(event: FileDragEvent): void {
      emit('file-drag', event)
    },

    simulateJsRuntime(options: MockJsRuntimeOptions = {}): void {
      jsRuntimeNeeded = options.needed ?? true
      if (options.failure !== undefined) {
        jsRuntimeFailure = options.failure
      }
      if (options.steps !== undefined) {
        jsRuntimeSteps = Math.max(1, options.steps)
      }
      if (options.stepMs !== undefined) {
        jsRuntimeStepMs = options.stepMs
      }
    },

    simulateAppUpdate(options: MockAppUpdateOptions = {}): void {
      if (options.update !== undefined) {
        appUpdate = options.update ? { ...options.update } : null
      } else {
        appUpdate = { ...MOCK_APP_UPDATE }
      }
      if (options.failure !== undefined) {
        appUpdateFailure = options.failure
      }
      if (options.steps !== undefined) {
        appUpdateSteps = Math.max(1, options.steps)
      }
      if (options.stepMs !== undefined) {
        appUpdateStepMs = options.stepMs
      }
    },

    reset(): void {
      jobs.clear()
      jobCount = 0
      jsRuntime = { ...DEFAULT_JS_RUNTIME }
      jsRuntimeNeeded = false
      jsRuntimeFailure = null
      jsRuntimeSteps = 5
      jsRuntimeStepMs = 120
      jsRuntimeCancelled = false
      appUpdate = null
      appUpdateFailure = null
      appUpdateSteps = 5
      appUpdateStepMs = 120
    },

    // The mock cannot open a browser; FND-06 wires the real system opener for FEED-04.
    open_external(): Promise<void> {
      return Promise.resolve()
    },

    // Nor an email app (FEED-05).
    open_email_report(): Promise<void> {
      return Promise.resolve()
    },

    subscribe<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): () => void {
      listeners[event].add(handler)
      if (event === 'file-drag') {
        startDomFileDrag()
      }
      return () => {
        listeners[event].delete(handler)
        if (event === 'file-drag' && listeners['file-drag'].size === 0) {
          stopDomFileDrag()
        }
      }
    },
  }
}

export const mockApi: MockApi = createMockApi()

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function isCancelled(job: Job): boolean {
  return job.state === 'cancelled'
}

function clone(job: Job): Job {
  return {
    ...job,
    items: job.items.map((item) => ({
      ...item,
      notice: item.notice ? { ...item.notice } : null,
      error: item.error ? { ...item.error } : null,
    })),
  }
}

function analyzeMockLink(url: string): LinkAnalysis {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    host = ''
  }

  const site = Object.entries(DOWNLOAD_SITES).find(
    ([domain]) => host === domain || host.endsWith(`.${domain}`),
  )?.[1]
  if (!site) {
    return { ok: false, error: { code: 'link-unsupported', args: {} } }
  }
  if (/private|unavailable/i.test(url)) {
    return { ok: false, error: { code: 'link-private', args: {} } }
  }

  const audioOnly = url.includes('audio-only')
  return {
    ok: true,
    info: {
      url,
      title: 'How to build a stone wall that lasts',
      site,
      durationSeconds: 222,
      // The webview never loads remote content (ARCHITECTURE §12); the engine will send a data URL.
      thumbnail: null,
      hasVideo: !audioOnly,
      qualities: MOCK_QUALITIES.filter((quality) => !audioOnly || quality.height === null).map((quality) => ({
        ...quality,
      })),
    },
  }
}

function extensionOf(path: string): string {
  const match = /\.[^.\\/]+$/.exec(path)
  return match ? match[0] : ''
}

// The engine reads the file content; the mock only has the name, so it lowers the extension.
function formatOf(path: string): string {
  const extension = extensionOf(path).slice(1).toLowerCase()
  if (extension === 'jpg') {
    return 'jpeg'
  }
  if (extension === 'tif') {
    return 'tiff'
  }
  return extension || 'unknown'
}

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false
}

// A stable, plausible size in bytes, so the queue can show "24.6 MB → 6.1 MB".
function estimatedSize(path: string): number {
  let hash = 0
  for (const char of path) {
    hash = (hash * 31 + char.charCodeAt(0)) % 1_000_003
  }
  return ((hash % 400) + 10) * 100 * 1024
}
