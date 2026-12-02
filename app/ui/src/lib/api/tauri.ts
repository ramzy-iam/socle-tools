import type {
  ClassifiedFile_Serialize as ClassifiedFileBinding,
  FileKind as EngineFileKind,
  ItemState as EngineItemState,
  Job as EngineJob,
  JobDone as EngineJobDone,
  JobFailed as EngineJobFailed,
  JobItemState as EngineJobItemState,
  JobProgress as EngineJobProgress,
  SettingsChanges_Deserialize as SettingsChangesBinding,
  SettingsView_Serialize as SettingsViewBinding,
  ToolInfo,
  Value,
} from '../bindings'
import { commands, events } from '../bindings'
import type {
  AppApi,
  AppEvents,
  ClassifiedFile,
  EngineError,
  FileKind,
  Job,
  JobDoneEvent,
  JobFailedEvent,
  JobItem,
  JobItemStateEvent,
  JobOrigin,
  JobProgressEvent,
  JobState,
  Settings,
  SettingsChanges,
  StartJobInput,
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
  zip: 'other',
  unknown: 'other',
}

export function mediaKindOf(kind: EngineFileKind | null): FileKind {
  return kind ? MEDIA_KIND[kind] : 'other'
}

// The engine names an operation in snake case ("image_convert"); the interface names the screen
// after the catalogue ("convert-images"). Only the screens wired to a real operation are listed.
const OPERATION_IDS: Record<string, string> = {
  'convert-images': 'image_convert',
  'compress-images': 'image_compress',
  'resize-images': 'image_resize',
}

const SCREEN_IDS: Record<string, string> = Object.fromEntries(
  Object.entries(OPERATION_IDS).map(([screen, operation]) => [operation, screen]),
)

function operationId(toolId: string): string {
  return OPERATION_IDS[toolId] ?? toolId
}

function screenId(toolId: string): string {
  return SCREEN_IDS[toolId] ?? toolId
}

interface TrackedJob {
  createdAt: string
  origin: JobOrigin
  finished: boolean
}

type TauriEvent<T> = { listen(callback: (event: { payload: T }) => void): Promise<() => void> }

// Inside Tauri the job commands and events come from the Rust core; the fallback
// keeps answering the commands the backend does not have yet.
export function createTauriApi(fallback: AppApi): AppApi {
  // Keeps createdAt and origin stable while a job is in the queue, and remembers which
  // jobs have finished so `clear_finished` can forget them.
  const tracked = new Map<string, TrackedJob>()
  let failedStarts = 0

  function remember(id: string, origin: JobOrigin, finished: boolean): TrackedJob {
    const meta = tracked.get(id)
    if (meta) {
      meta.finished = finished
      return meta
    }
    const created = { createdAt: new Date().toISOString(), origin, finished }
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
    const meta = remember(job.id, 'user', isFinished(job.state))
    const items = job.items.map(toJobItem)
    return {
      id: job.id,
      toolId: screenId(job.tool_id),
      state: job.state,
      origin: meta.origin,
      items,
      createdAt: meta.createdAt,
      error: job.state === 'failed' ? firstItemError(items) : null,
    }
  }

  return {
    ...fallback,

    async list_tools(): Promise<ToolDescriptor[]> {
      const tools = await commands.list_tools()
      return tools.map(toToolDescriptor)
    },

    async classify_files(paths: string[]): Promise<ClassifiedFile[]> {
      const files = await commands.classify_files(paths)
      return files.map(toClassifiedFile)
    },

    async start_job(input: StartJobInput): Promise<Job> {
      const origin = input.origin ?? 'user'
      try {
        const id = await commands.start_job(
          operationId(input.toolId),
          input.files,
          toOptions(input.options),
        )
        const meta = remember(id, origin, false)
        return {
          id,
          toolId: input.toolId,
          state: 'queued',
          origin: meta.origin,
          items: input.files.map((path) => ({
            path,
            state: 'queued',
            progress: null,
            output: null,
            keptOriginal: false,
            largerThanOriginal: false,
            inputSize: null,
            outputSize: null,
            error: null,
          })),
          createdAt: meta.createdAt,
          error: null,
        }
      } catch (rejection) {
        // The command rejects with a bare code, and the tool pages do not surface a
        // thrown error: hand them a failed job so the queue shows the message.
        failedStarts += 1
        const error = rejectedStartError(rejection, input.files[0])
        return {
          id: `start-failed-${failedStarts}`,
          toolId: input.toolId,
          state: 'failed',
          origin,
          items: input.files.map((path) => ({
            path,
            state: 'failed',
            progress: null,
            output: null,
            keptOriginal: false,
            largerThanOriginal: false,
            inputSize: null,
            outputSize: null,
            error,
          })),
          createdAt: new Date().toISOString(),
          error,
        }
      }
    },

    async cancel_job(jobId: string): Promise<void> {
      await commands.cancel_job(jobId)
      markFinished(jobId)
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
      // No history yet (JOB-07): clearing only forgets the finished jobs the app shows.
      for (const id of [...tracked.keys()]) {
        if (tracked.get(id)?.finished) {
          tracked.delete(id)
        }
      }
    },

    async get_settings(): Promise<Settings> {
      return toSettings(await commands.get_settings())
    },

    async set_settings(changes: SettingsChanges): Promise<Settings> {
      return toSettings(await commands.set_settings(toSettingsChanges(changes)))
    },

    async open_logs_folder(): Promise<void> {
      await commands.open_logs_folder()
    },

    subscribe<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): () => void {
      switch (event) {
        case 'job-progress':
          return listen(events.job_progress, (payload: EngineJobProgress) => {
            ;(handler as (event: JobProgressEvent) => void)(toJobProgress(payload))
          })
        case 'job-item-state':
          return listen(events.job_item_state, (payload: EngineJobItemState) => {
            ;(handler as (event: JobItemStateEvent) => void)(toItemStateEvent(payload))
          })
        case 'job-done':
          return listen(events.job_done, (payload: EngineJobDone) => {
            markFinished(payload.job_id)
            ;(handler as (event: JobDoneEvent) => void)({ jobId: payload.job_id })
          })
        case 'job-failed':
          return listen(events.job_failed, (payload: EngineJobFailed) => {
            markFinished(payload.job_id)
            ;(handler as (event: JobFailedEvent) => void)({ jobId: payload.job_id, error: null })
          })
        default:
          return fallback.subscribe(event, handler)
      }
    },
  }
}

function listen<T>(event: TauriEvent<T>, handler: (payload: T) => void): () => void {
  let active = true
  let unlisten: (() => void) | null = null
  void event
    .listen((received) => {
      handler(received.payload)
    })
    .then((stop) => {
      if (active) {
        unlisten = stop
      } else {
        stop()
      }
    })
    .catch(() => {
      // A listener that cannot be attached leaves the queue as it already is.
    })
  return () => {
    active = false
    unlisten?.()
    unlisten = null
  }
}

function toJobProgress(payload: EngineJobProgress): JobProgressEvent {
  return {
    jobId: payload.job_id,
    item: payload.item,
    progress: payload.progress.type === 'percent' ? payload.progress.value : null,
  }
}

function toItemStateEvent(payload: EngineJobItemState): JobItemStateEvent {
  const { state, error } = toItemState(payload.state)
  return { jobId: payload.job_id, item: payload.item, state, error }
}

function toItemState(state: EngineItemState): { state: JobState; error: EngineError | null } {
  if (state.state === 'failed') {
    return { state: 'failed', error: { code: state.code, args: {} } }
  }
  return { state: state.state, error: null }
}

function toJobItem(item: EngineJob['items'][number]): JobItem {
  const { state, error } = toItemState(item.state)
  const [output] = item.outputs
  return {
    path: item.path,
    state,
    progress: state === 'done' ? 100 : null,
    output: output?.path ?? null,
    keptOriginal: output?.kept_original ?? false,
    largerThanOriginal: output?.larger_than_original ?? false,
    inputSize: output?.input_size ?? null,
    outputSize: output?.output_size ?? null,
    error,
  }
}

function firstItemError(items: JobItem[]): EngineError | null {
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

function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] ?? path
}

function toSettings(view: SettingsViewBinding): Settings {
  return {
    theme: view.theme,
    language: view.language,
    systemLanguage: view.system_language,
    sidebarCollapsed: view.sidebar_collapsed,
    outputFolder: view.output_folder,
    welcomeSeen: view.welcome_seen,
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
  return result
}

// The generated `Value` is recursive JSON; the tool controls only pass JSON values.
function toOptions(options: Record<string, unknown> | undefined): Value {
  return (options ?? {}) as Value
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
