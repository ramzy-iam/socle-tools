// Contract between the interface and the Rust core (ARCHITECTURE §5 and §7.3).
// Inside Tauri the commands the backend already has go to bindings.ts; everything
// else, and every call in the browser or in the tests, still reaches the mock.
import { isTauri } from '@tauri-apps/api/core'
import { mockApi } from './mock'
import { createTauriApi } from './tauri'

export type Theme = 'system' | 'light' | 'dark'

// The groups the screens work with; the engine's FileKind is more precise (jpeg,
// png, heic…), so the Tauri api maps it onto these.
export type FileKind = 'pdf' | 'image' | 'video' | 'audio' | 'other'

export interface ToolDescriptor {
  id: string
  accepts: FileKind[]
}

export interface ClassifiedFile {
  path: string
  kind: FileKind
  /** The format the engine detected (jpeg, heic…); null when it could not read the file. */
  format: string | null
  /** The engine's code when it could not read the file; the file is then 'other'. */
  error: string | null
  pages?: number | null
  width?: number | null
  height?: number | null
  bytes?: number | null
}

export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'

export type JobOrigin = 'user' | 'assistant'

export interface EngineError {
  code: string
  args: Record<string, string>
}

export interface JobOutput {
  path: string
  size: number | null
  /** The output is a copy of the original because it could not be made smaller. */
  keptOriginal: boolean
}

export interface JobItem {
  path: string
  state: JobState
  /** 0-100, or null when the tool cannot tell how far it is. */
  progress: number | null
  /** A download's speed in bytes per second; null for other tools or when it cannot tell. */
  speed: number | null
  /** A download's seconds left; null for other tools or when it cannot tell. */
  eta: number | null
  /** The pieces are downloaded and being put together. */
  finishing: boolean
  /** The first output, the one "Show in folder" reveals. */
  output: string | null
  /** Every file the item wrote; a split into pages writes one per page. */
  outputs: JobOutput[]
  /** The output is a copy of the original because it could not be made smaller. */
  keptOriginal: boolean
  /** The output is larger than the original because its metadata was removed. */
  largerThanOriginal: boolean
  /** Bytes read from the original and written to the output, for the "4.2 MB → 1.1 MB" line. */
  inputSize: number | null
  outputSize: number | null
  /** Why a done item has no output, such as `not-smaller`; null otherwise. */
  notice: EngineError | null
  error: EngineError | null
}

export interface Job {
  id: string
  toolId: string
  state: JobState
  /** Who started the job; the app starts every job from its own screens today. */
  origin: JobOrigin
  /** How many files a done job could not process; 0 for a running, failed or cancelled job. */
  skipped: number
  items: JobItem[]
  createdAt: string
  error: EngineError | null
  /** A download's title from the analysis, shown in the queue instead of the link. */
  title?: string
  /**
   * The output format chosen on a tool screen. `list_jobs` carries no options, so the
   * interface keeps the choice on the job it started and the queue names it in the row.
   */
  format?: string
}

export interface StartJobInput {
  toolId: string
  files: string[]
  options?: Record<string, unknown>
  origin?: JobOrigin
  /** The folder chosen on the tool screen; null means the Settings folder or next to the originals. */
  outputFolder?: string | null
}

export interface DownloadQuality {
  /** Stable id the engine uses for the chosen track, such as "2160" or "audio-only". */
  id: string
  /** Vertical resolution; null when the option has no image (audio only). */
  height: number | null
  /** Container the site offers, such as MP4 or MP3. */
  format: string
  /** Size estimated by the engine, in bytes; null when the site gives none. */
  sizeBytes: number | null
}

export interface DownloadInfo {
  url: string
  title: string
  site: string
  /** Null for a live stream, or when the site does not say how long the video is. */
  durationSeconds: number | null
  /** Data URL of the thumbnail, or null: the interface never loads remote content (ARCHITECTURE §12). */
  thumbnail: string | null
  /** False for a link with sound only. */
  hasVideo: boolean
  qualities: DownloadQuality[]
}

export type LinkAnalysis = { ok: true; info: DownloadInfo } | { ok: false; error: EngineError }

/** The extra component some sites need, as the screen shows it before asking. */
export interface JsRuntimeStatus {
  /** The installed version; null once Settings → Storage removed it. */
  installedVersion: string | null
  /** The size of the download, shown before asking. */
  downloadBytes: number
  /** The space it takes once installed. */
  installedBytes: number
}

export interface JsRuntimeProgressEvent {
  receivedBytes: number
  totalBytes: number
}

/** An app update the interface can show, from the Tauri updater plugin (UPD-01, UPD-07). */
export interface AppUpdate {
  version: string
  notes: string | null
  /** The size the release announces; null when it does not say. */
  sizeBytes: number | null
  /** False on a Linux install that cannot update itself (not an AppImage). */
  installable: boolean
}

export interface AppUpdateProgressEvent {
  receivedBytes: number
  totalBytes: number
}

export interface Settings {
  theme: Theme
  /** The saved choice; null means "follow the system". */
  language: string | null
  /** The language of the operating system, never sent back as a saved choice. */
  systemLanguage: string | null
  sidebarCollapsed: boolean
  outputFolder: string | null
  welcomeSeen: boolean
  /** The one-time download reminder has been shown. */
  downloadReminderSeen: boolean
  /** The app update version dismissed with Later; not announced again until a newer one. */
  dismissedUpdateVersion: string | null
}

/** The fields a change may set. An absent field keeps its value; an explicit null resets it. */
export interface SettingsChanges {
  language?: string | null
  theme?: Theme
  outputFolder?: string | null
  welcomeSeen?: boolean
  sidebarCollapsed?: boolean
  downloadReminderSeen?: boolean
  dismissedUpdateVersion?: string | null
}

export type StorageCategoryId =
  // Rust still reports 'assistant-activity'; the Storage screen hides it until assistants return.
  'components' | 'temporary' | 'logs' | 'job-history' | 'assistant-activity' | 'essential'

export interface StorageCategory {
  id: StorageCategoryId
  bytes: number
  removable: boolean
}

export interface StorageUsage {
  categories: StorageCategory[]
}

export interface JobProgressEvent {
  jobId: string
  /** Index of the item in the job, as the engine reports it. */
  item: number
  progress: number | null
  /** A download's speed in bytes per second; null otherwise. */
  speed: number | null
  /** A download's seconds left; null otherwise. */
  eta: number | null
  /** The pieces are downloaded and being put together. */
  finishing: boolean
}

export interface JobItemStateEvent {
  jobId: string
  item: number
  state: JobState
  error: EngineError | null
  /** The reason a done item kept no output; null otherwise. */
  notice: EngineError | null
}

export interface JobDoneEvent {
  jobId: string
  /** How many items failed and were skipped; the engine sends it once, when the job ends. */
  skipped: number
}

export interface JobFailedEvent {
  jobId: string
  /** The engine sends no job-level error; the first failed item carries the code. */
  error: EngineError | null
}

export interface FilesOpenedEvent {
  paths: string[]
}

/** A drag of files over the window, from the native drag-and-drop event: real paths, never names. */
export type FileDragEvent = { type: 'enter' } | { type: 'leave' } | { type: 'drop'; paths: string[] }

// AI assistants are out of every release (PLAN §6); the Rust core still has their commands.

export interface AppEvents {
  'job-progress': JobProgressEvent
  'job-item-state': JobItemStateEvent
  'job-done': JobDoneEvent
  'job-failed': JobFailedEvent
  'files-opened': FilesOpenedEvent
  'file-drag': FileDragEvent
  'js-runtime-progress': JsRuntimeProgressEvent
  'app-update-progress': AppUpdateProgressEvent
  'app-update-available': AppUpdate
}

export interface AppApi {
  list_tools(): Promise<ToolDescriptor[]>
  /** The version Rust and Tauri are built with, shown in About. */
  app_version(): Promise<string>
  /** The OS and architecture the app runs on, such as "windows x86_64". */
  system_info(): Promise<string>
  /** The version of the download part in use, shown in About. */
  download_support_version(): Promise<string>
  /** The text on the clipboard; rejects with `clipboard-unreadable` when there is none. */
  read_clipboard_text(): Promise<string>
  classify_files(paths: string[]): Promise<ClassifiedFile[]>
  /** How many pages the PDF has; rejects with the engine's code when it cannot read it. */
  count_pdf_pages(path: string): Promise<number>
  analyze_link(url: string): Promise<LinkAnalysis>
  get_js_runtime(): Promise<JsRuntimeStatus>
  /** Downloads the extra component after the person agreed; rejects with an error code. */
  install_js_runtime(): Promise<JsRuntimeStatus>
  /** Stops the install; the pending `install_js_runtime` rejects with `cancelled`. */
  cancel_js_runtime_install(): Promise<void>
  /** Checks the update server; null means the installed version is the latest. */
  check_app_update(): Promise<AppUpdate | null>
  /** Downloads the update kept by the last check, sending `app-update-progress`. */
  download_app_update(): Promise<void>
  /** Installs the downloaded, verified update and restarts the app. */
  install_app_update(): Promise<void>
  start_job(input: StartJobInput): Promise<Job>
  cancel_job(jobId: string): Promise<void>
  /** Forgets one finished job; its result files stay where they were saved. */
  remove_job(jobId: string): Promise<void>
  /** Runs the failed items of a job again, as a new job; the finished ones stay as they are. */
  retry_items(jobId: string, paths: string[]): Promise<Job>
  clear_finished(): Promise<void>
  list_jobs(): Promise<Job[]>
  get_settings(): Promise<Settings>
  /** Saves only the fields given; the returned settings are the saved ones. */
  set_settings(changes: SettingsChanges): Promise<Settings>
  get_storage_usage(): Promise<StorageUsage>
  clear_storage(category: StorageCategoryId): Promise<StorageUsage>
  free_up_space(): Promise<StorageUsage>
  open_logs_folder(): Promise<void>
  /** The last 200 lines of the newest log file, to copy into a report; empty when there are none. */
  recent_logs(): Promise<string>
  /** Opens the third-party licences bundled with the app; rejects with an error code. */
  open_third_party_licenses(): Promise<void>
  pick_files(): Promise<string[]>
  pick_folder(): Promise<string | null>
  reveal_in_folder(path: string): Promise<void>
  open_external(url: string): Promise<void>
  /** Opens the email app on a new message to the support address (FEED-05); nothing is sent. */
  open_email_report(subject: string, body: string): Promise<void>
  subscribe<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): () => void
}

export function createApi(): AppApi {
  return isTauri() ? createTauriApi(mockApi) : mockApi
}

export const api: AppApi = createApi()
