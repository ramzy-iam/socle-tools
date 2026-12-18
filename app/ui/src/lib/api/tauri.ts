import { getCurrentWebview, type DragDropEvent } from '@tauri-apps/api/webview'
import type {
  AppUpdate as AppUpdateBinding,
  ClassifiedFile as ClassifiedFileBinding,
  DownloadInfo as DownloadInfoBinding,
  FileKind as EngineFileKind,
  ItemState as EngineItemState,
  Job as EngineJob,
  JobItemState as EngineJobItemState,
  JsRuntimeStatus as JsRuntimeStatusBinding,
  JsonValue,
  Progress as EngineProgress,
  SettingsChanges as SettingsChangesBinding,
  SettingsView as SettingsViewBinding,
  ToolInfo,
} from '../bindings'
import { commands, events } from '../bindings'
import { findToolByOperation, operationOf } from '../catalog'
import { fileName } from '../file-drop'
import type {
  AppApi,
  AppEvents,
  AppUpdate,
  AppUpdateProgressEvent,
  ClassifiedFile,
  DownloadInfo,
  DownloadQuality,
  EngineError,
  FileDragEvent,
  FileKind,
  Job,
  JobDoneEvent,
  JobFailedEvent,
  JobItemStateEvent,
  JobProgressEvent,
  JobState,
  JsRuntimeProgressEvent,
  JsRuntimeStatus,
  LinkAnalysis,
  Settings,
  SettingsChanges,
  StartJobInput,
  StorageCategoryId,
  StorageUsage,
  ToolDescriptor,
} from './api'

// The engine names the concrete format; the screens group by medium.
const MEDIA_KIND: Record<EngineFileKind, FileKind> = {
  pdf: 'pdf',
  jpeg: 'image',
  png: 'image',
  webp: 'image',
  heic: 'image',
  avif: 'image',
  gif: 'image',
  tiff: 'image',
  bmp: 'image',
  mp4: 'video',
  mov: 'video',
  mkv: 'video',
  webm: 'video',
  mp3: 'audio',
  m4a: 'audio',
  wav: 'audio',
  flac: 'audio',
  aac: 'audio',
  ogg: 'audio',
  zip: 'other',
  unknown: 'other',
}

export function mediaKindOf(kind: EngineFileKind | null): FileKind {
  return kind ? MEDIA_KIND[kind] : 'other'
}

// The engine knows its operations; the screens know their tool ids.
function screenToolId(operation: string): string {
  return findToolByOperation(operation)?.tool.id ?? operation
}

interface TrackedJob {
  createdAt: string
  finished: boolean
  /** The screen id of the tool, so a retry can give the new job the same tool. */
  toolId: string
}

// Inside Tauri the job commands and events come from the Rust core; the fallback
// keeps answering the commands the backend does not have yet.
export function createTauriApi(fallback: AppApi): AppApi {
  // Keeps createdAt stable while a job is in the queue, and remembers its tool and
  // which jobs have finished so `clear_finished` can forget them.
  const tracked = new Map<string, TrackedJob>()
  let failedStarts = 0

  function remember(id: string, toolId: string, finished: boolean): TrackedJob {
    const meta = tracked.get(id)
    if (meta) {
      meta.finished = finished
      meta.toolId = toolId
      return meta
    }
    const created = { createdAt: new Date().toISOString(), finished, toolId }
    tracked.set(id, created)
    return created
  }

  function markFinished(jobId: string): void {
    const meta = tracked.get(jobId)
    if (meta) {
      meta.finished = true
    }
  }

  function toJob(job: EngineJob): Job {
    const toolId = screenToolId(job.tool_id)
    const meta = remember(job.id, toolId, isFinished(job.state))
    const items = job.items.map(toJobItem)
    return {
      id: job.id,
      toolId,
      state: job.state,
      origin: job.origin,
      skipped: job.skipped,
      items,
      createdAt: meta.createdAt,
      error: job.state === 'failed' ? firstItemError(items) : null,
    }
  }

  // The tool screens only know their screen id; the engine only knows its operations.
  // A tool whose story has not registered one is refused before Rust sees it.
  function failedStart(input: StartJobInput, rejection: unknown): Job {
    failedStarts += 1
    const error = rejectedStartError(rejection, input.files[0])
    return {
      id: `start-failed-${failedStarts}`,
      toolId: input.toolId,
      state: 'failed',
      origin: 'user',
      skipped: 0,
      items: input.files.map((path) => ({
        path,
        state: 'failed',
        progress: null,
        speed: null,
        eta: null,
        finishing: false,
        output: null,
        outputs: [],
        keptOriginal: false,
        largerThanOriginal: false,
        inputSize: null,
        outputSize: null,
        notice: null,
        error,
      })),
      createdAt: new Date().toISOString(),
      error,
    }
  }

  // A job the engine has just accepted: the queue shows it as soon as Rust returns its
  // id, and `list_jobs` refreshes its items as they move on.
  function queuedJob(id: string, toolId: string, files: readonly string[], origin: Job['origin']): Job {
    const meta = remember(id, toolId, false)
    return {
      id,
      toolId,
      state: 'queued',
      origin,
      skipped: 0,
      items: files.map((path) => ({
        path,
        state: 'queued',
        progress: null,
        speed: null,
        eta: null,
        finishing: false,
        output: null,
        outputs: [],
        keptOriginal: false,
        largerThanOriginal: false,
        inputSize: null,
        outputSize: null,
        notice: null,
        error: null,
      })),
      createdAt: meta.createdAt,
      error: null,
    }
  }

  return {
    ...fallback,

    async list_tools(): Promise<ToolDescriptor[]> {
      const tools = await commands.list_tools()
      return tools.map(toToolDescriptor)
    },

    async app_version(): Promise<string> {
      return commands.app_version()
    },

    async system_info(): Promise<string> {
      return commands.system_info()
    },

    async download_support_version(): Promise<string> {
      return commands.download_support_version()
    },

    async read_clipboard_text(): Promise<string> {
      return commands.read_clipboard_text()
    },

    async classify_files(paths: string[]): Promise<ClassifiedFile[]> {
      return (await commands.classify_files(paths)).map(toClassifiedFile)
    },

    async count_pdf_pages(path: string): Promise<number> {
      return commands.count_pdf_pages(path)
    },

    async analyze_link(url: string): Promise<LinkAnalysis> {
      try {
        return { ok: true, info: toDownloadInfo(await commands.analyze_link(url)) }
      } catch (rejection) {
        return { ok: false, error: analyzeError(rejection) }
      }
    },

    async get_js_runtime(): Promise<JsRuntimeStatus> {
      return toJsRuntimeStatus(await commands.get_js_runtime())
    },

    async install_js_runtime(): Promise<JsRuntimeStatus> {
      return toJsRuntimeStatus(await commands.install_js_runtime())
    },

    async cancel_js_runtime_install(): Promise<void> {
      await commands.cancel_js_runtime_install()
    },

    async check_app_update(): Promise<AppUpdate | null> {
      const update = await commands.check_app_update()
      return update === null ? null : toAppUpdate(update)
    },

    async download_app_update(): Promise<void> {
      await commands.download_app_update()
    },

    async install_app_update(): Promise<void> {
      await commands.install_app_update()
    },

    async start_job(input: StartJobInput): Promise<Job> {
      const operation = operationOf(input.toolId)
      if (operation === undefined) {
        return failedStart(input, 'unknown-tool')
      }
      try {
        const id = await commands.start_job(
          operation,
          input.files,
          toOptions(input.options),
          input.outputFolder ?? null,
        )
        return queuedJob(id, input.toolId, input.files, 'user')
      } catch (rejection) {
        // The command rejects with a bare code, and the tool pages do not surface a
        // thrown error: hand them a failed job so the queue shows the message.
        return failedStart(input, rejection)
      }
    },

    async retry_items(jobId: string, paths: string[]): Promise<Job> {
      const source = tracked.get(jobId)
      if (!source) {
        // The queue only retries a job it is showing, which start_job or list_jobs recorded.
        throw new Error(`retry_items: job ${jobId} is not in the queue`)
      }
      const id = await commands.retry_items(jobId, paths)
      return queuedJob(id, source.toolId, paths, 'user')
    },

    async cancel_job(jobId: string): Promise<void> {
      await commands.cancel_job(jobId)
      markFinished(jobId)
    },

    async remove_job(jobId: string): Promise<void> {
      await commands.remove_job(jobId)
      tracked.delete(jobId)
    },

    async list_jobs(): Promise<Job[]> {
      const jobs = await commands.list_jobs()
      const listed = new Set(jobs.map((job) => job.id))
      for (const id of [...tracked.keys()]) {
        if (!listed.has(id)) {
          tracked.delete(id)
        }
      }
      return jobs.map(toJob)
    },

    async clear_finished(): Promise<void> {
      // Rust now forgets the finished jobs; the tracked map forgets them too.
      await commands.clear_finished()
      for (const id of [...tracked.keys()]) {
        if (tracked.get(id)?.finished) {
          tracked.delete(id)
        }
      }
    },

    async pick_files(): Promise<string[]> {
      return commands.pick_files()
    },

    async pick_folder(): Promise<string | null> {
      return commands.pick_folder()
    },

    async get_settings(): Promise<Settings> {
      return toSettings(await commands.get_settings())
    },

    async set_settings(changes: SettingsChanges): Promise<Settings> {
      return toSettings(await commands.set_settings(toSettingsChanges(changes)))
    },

    async get_storage_usage(): Promise<StorageUsage> {
      return commands.get_storage_usage()
    },

    async clear_storage(category: StorageCategoryId): Promise<StorageUsage> {
      return commands.clear_storage(category)
    },

    async free_up_space(): Promise<StorageUsage> {
      return commands.free_up_space()
    },

    async open_logs_folder(): Promise<void> {
      await commands.open_logs_folder()
    },

    async open_external(url: string): Promise<void> {
      await commands.open_project_page(url)
    },

    async open_email_report(subject: string, body: string): Promise<void> {
      await commands.open_email_report(subject, body)
    },

    async recent_logs(): Promise<string> {
      return commands.recent_logs()
    },

    async open_third_party_licenses(): Promise<void> {
      await commands.open_third_party_licenses()
    },

    async reveal_in_folder(path: string): Promise<void> {
      await commands.reveal_in_folder(path)
    },

    subscribe<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): () => void {
      switch (event) {
        case 'job-progress': {
          const onProgress = handler as (event: JobProgressEvent) => void
          return attach('job-progress', () =>
            events.job_progress((payload) => {
              for (const entry of payload.items) {
                onProgress(toProgressEvent(payload.job_id, entry.item, entry.progress))
              }
            }),
          )
        }
        case 'job-item-state': {
          const onItemState = handler as (event: JobItemStateEvent) => void
          return attach('job-item-state', () =>
            events.job_item_state((payload) => onItemState(toItemStateEvent(payload))),
          )
        }
        case 'job-done': {
          const onDone = handler as (event: JobDoneEvent) => void
          return attach('job-done', () =>
            events.job_done((payload) => {
              markFinished(payload.job_id)
              onDone({ jobId: payload.job_id, skipped: payload.skipped })
            }),
          )
        }
        case 'job-failed': {
          const onFailed = handler as (event: JobFailedEvent) => void
          return attach('job-failed', () =>
            events.job_failed((payload) => {
              markFinished(payload.job_id)
              onFailed({ jobId: payload.job_id, error: null })
            }),
          )
        }
        case 'js-runtime-progress': {
          const onProgress = handler as (event: JsRuntimeProgressEvent) => void
          return attach('js-runtime-progress', () =>
            events.js_runtime_progress((payload) =>
              onProgress({
                receivedBytes: payload.received_bytes,
                totalBytes: payload.total_bytes,
              }),
            ),
          )
        }
        case 'file-drag': {
          const onDrag = handler as (event: FileDragEvent) => void
          return attach('file-drag', () =>
            getCurrentWebview().onDragDropEvent((event) => {
              const drag = toFileDrag(event.payload)
              if (drag) {
                onDrag(drag)
              }
            }),
          )
        }
        case 'app-update-progress': {
          const onProgress = handler as (event: AppUpdateProgressEvent) => void
          return attach('app-update-progress', () =>
            events.app_update_progress((payload) =>
              onProgress({
                receivedBytes: payload.received_bytes,
                totalBytes: payload.total_bytes,
              }),
            ),
          )
        }
        case 'app-update-available': {
          const onAvailable = handler as (event: AppUpdate) => void
          return attach('app-update-available', () =>
            events.app_update_available((payload) => onAvailable(toAppUpdate(payload))),
          )
        }
        default:
          return fallback.subscribe(event, handler)
      }
    },
  }
}

function toFileDrag(event: DragDropEvent): FileDragEvent | null {
  switch (event.type) {
    case 'enter':
      return { type: 'enter' }
    case 'leave':
      return { type: 'leave' }
    case 'drop':
      return { type: 'drop', paths: event.paths }
    case 'over':
      return null
  }
}

function attach(name: string, start: () => Promise<() => void>): () => void {
  let active = true
  let unlisten: (() => void) | null = null
  void start()
    .then((stop) => {
      if (active) {
        unlisten = stop
        return
      }
      stop()
    })
    .catch((error: unknown) => {
      console.error(`${name}: listener not attached`, error)
    })
  return () => {
    active = false
    unlisten?.()
    unlisten = null
  }
}

function toItemStateEvent(payload: EngineJobItemState): JobItemStateEvent {
  const { state, error, notice } = toItemState(payload.state)
  return { jobId: payload.job_id, item: payload.item, state, error, notice }
}

function toProgressEvent(jobId: string, item: number, progress: EngineProgress): JobProgressEvent {
  switch (progress.type) {
    case 'percent':
      return { jobId, item, progress: progress.value, speed: null, eta: null, finishing: false }
    case 'downloading':
      return {
        jobId,
        item,
        progress: progress.value.percent,
        speed: progress.value.speed_bps,
        eta: progress.value.eta_seconds,
        finishing: false,
      }
    case 'finishing':
      return { jobId, item, progress: null, speed: null, eta: null, finishing: true }
    case 'unknown':
      return { jobId, item, progress: null, speed: null, eta: null, finishing: false }
  }
}

function toItemState(state: EngineItemState): {
  state: JobState
  error: EngineError | null
  notice: EngineError | null
} {
  if (state.state === 'failed') {
    return {
      state: 'failed',
      error: { code: state.error.code, args: { ...state.error.args } },
      notice: null,
    }
  }
  if (state.state === 'done') {
    return {
      state: 'done',
      error: null,
      notice: state.notice ? { code: state.notice.code, args: { ...state.notice.args } } : null,
    }
  }
  return { state: state.state, error: null, notice: null }
}

function toJobItem(item: EngineJob['items'][number]): Job['items'][number] {
  const { state, error, notice } = toItemState(item.state)
  const outputs = item.outputs.map((output) => ({
    path: output.path,
    size: output.size,
    keptOriginal: output.kept_original,
  }))
  return {
    path: item.path,
    state,
    progress: state === 'done' ? 100 : null,
    speed: null,
    eta: null,
    finishing: false,
    output: outputs[0]?.path ?? null,
    outputs,
    keptOriginal: outputs.some((output) => output.keptOriginal),
    largerThanOriginal: false,
    inputSize: item.size,
    outputSize:
      item.outputs.length > 0 ? item.outputs.reduce((total, output) => total + output.size, 0) : null,
    notice,
    error,
  }
}

function firstItemError(items: Job['items']): EngineError {
  return items.find((item) => item.error)?.error ?? { code: 'job-failed', args: {} }
}

function isFinished(state: JobState): boolean {
  return state === 'done' || state === 'failed' || state === 'cancelled'
}

// The engine rejects a start with a bare code; the first file is the only name at hand
// for the messages that take one.
function rejectedStartError(rejection: unknown, firstFile: string | undefined): EngineError {
  const code = typeof rejection === 'string' ? rejection : 'job-failed'
  return { code, args: firstFile ? { name: fileName(firstFile) } : {} }
}

function toDownloadInfo(info: DownloadInfoBinding): DownloadInfo {
  return {
    url: info.url,
    title: info.title,
    site: info.site,
    durationSeconds: info.duration_seconds,
    thumbnail: info.thumbnail,
    hasVideo: info.has_video,
    qualities: info.qualities.map((quality): DownloadQuality => ({
      id: quality.id,
      height: quality.height,
      format: quality.format,
      sizeBytes: quality.size_bytes,
    })),
  }
}

function toJsRuntimeStatus(status: JsRuntimeStatusBinding): JsRuntimeStatus {
  return {
    installedVersion: status.installed_version,
    downloadBytes: status.download_bytes,
    installedBytes: status.installed_bytes,
  }
}

function toAppUpdate(update: AppUpdateBinding): AppUpdate {
  return {
    version: update.version,
    notes: update.notes,
    sizeBytes: update.size_bytes,
    installable: update.installable,
  }
}

// The command rejects with a bare error code, as start_job does.
function analyzeError(rejection: unknown): EngineError {
  return { code: typeof rejection === 'string' ? rejection : 'download-failed', args: {} }
}

function toSettings(view: SettingsViewBinding): Settings {
  return {
    theme: view.theme,
    language: view.language,
    systemLanguage: view.system_language,
    sidebarCollapsed: view.sidebar_collapsed,
    outputFolder: view.output_folder,
    welcomeSeen: view.welcome_seen,
    downloadReminderSeen: view.download_reminder_seen,
    dismissedUpdateVersion: view.dismissed_update_version,
  }
}

// Only the fields the change carries cross the bridge: an absent field means "no
// change" to the backend, while an explicit null resets it.
function toSettingsChanges(changes: SettingsChanges): SettingsChangesBinding {
  const result: SettingsChangesBinding = {}
  if (changes.language !== undefined) result.language = changes.language
  if (changes.theme !== undefined) result.theme = changes.theme
  if (changes.outputFolder !== undefined) result.output_folder = changes.outputFolder
  if (changes.welcomeSeen !== undefined) result.welcome_seen = changes.welcomeSeen
  if (changes.sidebarCollapsed !== undefined) result.sidebar_collapsed = changes.sidebarCollapsed
  if (changes.downloadReminderSeen !== undefined) {
    result.download_reminder_seen = changes.downloadReminderSeen
  }
  if (changes.dismissedUpdateVersion !== undefined) {
    result.dismissed_update_version = changes.dismissedUpdateVersion
  }
  return result
}

// The tool screens only pass JSON values.
function toOptions(options: Record<string, unknown> | undefined): JsonValue {
  return (options ?? {}) as JsonValue
}

function toToolDescriptor(tool: ToolInfo): ToolDescriptor {
  return {
    id: tool.id,
    accepts: [...new Set(tool.accepts.map(mediaKindOf))],
  }
}

function toClassifiedFile(file: ClassifiedFileBinding): ClassifiedFile {
  return {
    path: file.path,
    kind: mediaKindOf(file.kind),
    format: file.kind,
    error: file.error,
  }
}
