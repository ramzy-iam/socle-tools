// Generated from the Rust commands and types by `pnpm bindings`. Do not edit by hand.

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export const commands = {
  app_version: () => invoke<string>('app_version'),
  system_info: () => invoke<string>('system_info'),
  download_support_version: () => invoke<string>('download_support_version'),
  check_app_update: () => invoke<AppUpdate | null>('check_app_update'),
  download_app_update: () => invoke<null>('download_app_update'),
  install_app_update: () => invoke<null>('install_app_update'),
  read_clipboard_text: () => invoke<string>('read_clipboard_text'),
  pick_files: () => invoke<Array<string>>('pick_files'),
  pick_folder: () => invoke<string | null>('pick_folder'),
  classify_files: (paths: Array<string>) => invoke<Array<ClassifiedFile>>('classify_files', { paths }),
  count_pdf_pages: (path: string) => invoke<number>('count_pdf_pages', { path }),
  open_third_party_licenses: () => invoke<null>('open_third_party_licenses'),
  open_logs_folder: () => invoke<null>('open_logs_folder'),
  recent_logs: () => invoke<string>('recent_logs'),
  get_settings: () => invoke<SettingsView>('get_settings'),
  set_settings: (changes: SettingsChanges) => invoke<SettingsView>('set_settings', { changes }),
  start_job: (tool: string, files: Array<string>, options: JsonValue, outputFolder: string | null) => invoke<string>('start_job', { tool, files, options, outputFolder }),
  retry_items: (jobId: string, paths: Array<string>) => invoke<string>('retry_items', { jobId, paths }),
  cancel_job: (jobId: string) => invoke<null>('cancel_job', { jobId }),
  list_jobs: () => invoke<Array<Job>>('list_jobs'),
  remove_job: (jobId: string) => invoke<null>('remove_job', { jobId }),
  clear_finished: () => invoke<null>('clear_finished'),
  reveal_in_folder: (path: string) => invoke<null>('reveal_in_folder', { path }),
  analyze_link: (url: string) => invoke<DownloadInfo>('analyze_link', { url }),
  get_js_runtime: () => invoke<JsRuntimeStatus>('get_js_runtime'),
  install_js_runtime: () => invoke<JsRuntimeStatus>('install_js_runtime'),
  cancel_js_runtime_install: () => invoke<null>('cancel_js_runtime_install'),
  list_tools: () => invoke<Array<ToolInfo>>('list_tools'),
  get_storage_usage: () => invoke<StorageUsage>('get_storage_usage'),
  clear_storage: (category: StorageCategoryId) => invoke<StorageUsage>('clear_storage', { category }),
  free_up_space: () => invoke<StorageUsage>('free_up_space'),
  open_project_page: (url: string) => invoke<null>('open_project_page', { url }),
  open_email_report: (subject: string, body: string) => invoke<null>('open_email_report', { subject, body }),
};

export const events = {
  job_progress: (handler: (payload: JobProgress) => void) => listen<JobProgress>('job-progress', (event) => handler(event.payload)),
  job_item_state: (handler: (payload: JobItemState) => void) => listen<JobItemState>('job-item-state', (event) => handler(event.payload)),
  job_done: (handler: (payload: JobDone) => void) => listen<JobDone>('job-done', (event) => handler(event.payload)),
  job_failed: (handler: (payload: JobFailed) => void) => listen<JobFailed>('job-failed', (event) => handler(event.payload)),
  js_runtime_progress: (handler: (payload: JsRuntimeProgress) => void) => listen<JsRuntimeProgress>('js-runtime-progress', (event) => handler(event.payload)),
  app_update_progress: (handler: (payload: AppUpdateProgress) => void) => listen<AppUpdateProgress>('app-update-progress', (event) => handler(event.payload)),
  app_update_available: (handler: (payload: AppUpdate) => void) => listen<AppUpdate>('app-update-available', (event) => handler(event.payload)),
};

export const optionDefaults = {
  ConvertOptions: {"format":"jpg","quality":85,"background":"#ffffff","keep_metadata":false},
  CompressOptions: {"level":"recommended","lossy_png":false,"keep_metadata":false},
  ResizeOptions: {"mode":"longest-side","value":1920,"do_not_enlarge":true,"format":null,"quality":85},
  ImagesToPdfOptions: {"page_size":"a4","margin_mm":10},
  MergeOptions: {"bookmarks":true},
  PdfCompressOptions: {"level":"recommended"},
  PdfToImagesOptions: {"format":"png","dpi":150,"quality":85},
  MediaConvertOptions: {"format":"mp4"},
  ExtractAudioOptions: {"format":"mp3"},
  AudioConvertOptions: {"format":"mp3"},
  VideoCompressOptions: {"preset":"message","size_mb":10},
  MediaDownloadOptions: {"quality":"best-1080"},
} as const;

/**
 * An update the interface can show: its version, what is new, its size, and whether this
 * installation can apply it.
 */
export type AppUpdate = { version: string, notes: string | null, size_bytes: number | null, installable: boolean, };

/**
 * Sent while the update downloads, a few times a second, and once complete.
 */
export type AppUpdateProgress = { received_bytes: number, total_bytes: number, };

export type AudioConvertOptions = { format?: AudioTarget, };

export type AudioFormat = "mp3" | "m4a" | "wav";

export type AudioTarget = "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a";

/**
 * One entry per path: its kind, or the error code that explains why it was not classified.
 */
export type ClassifiedFile = { path: string, kind: FileKind | null, error: string | null, };

export type CompressLevel = "recommended" | "strong";

export type CompressOptions = { level?: CompressLevel, 
/**
 * Lets PNG files lose a few colours (a palette of up to 256) to become much lighter.
 */
lossy_png?: boolean, keep_metadata?: boolean, };

export type ConvertOptions = { format?: Format, quality?: number, 
/**
 * What transparent areas become in a JPG or BMP, as `#rrggbb`.
 */
background?: string, keep_metadata?: boolean, };

/**
 * What a link shows before it is downloaded, and the qualities it offers.
 */
export type DownloadInfo = { url: string, title: string, 
/**
 * The site's address without `www.` (`youtube.com`), else yt-dlp's name for it.
 */
site: string, 
/**
 * `None` for a live stream or a site that does not say.
 */
duration_seconds: number | null, 
/**
 * The picture as a `data:` URL, since the interface never loads remote content; `None` when
 * the site gives none or it is not a JPEG, PNG or WebP picture.
 */
thumbnail: string | null, 
/**
 * False for a link with sound only.
 */
has_video: boolean, 
/**
 * One per picture height the video offers, highest first.
 */
qualities: Array<DownloadQuality>, };

/**
 * One height a video offers, or its sound, with the size of what downloading it would give.
 */
export type DownloadQuality = { 
/**
 * The height as text (`"1080"`), stable for DL-05's options; `"audio-only"` for the sound.
 */
id: string, 
/**
 * `None` for the sound only, which has no picture.
 */
height: number | null, 
/**
 * The container of the result: MP4 for a video, MP3 for the sound only.
 */
format: string, 
/**
 * Estimated from what the site says, in bytes; `None` when it does not say.
 */
size_bytes: number | null, };

export type ExtractAudioOptions = { format?: AudioFormat, };

export type FileKind = "pdf" | "jpeg" | "png" | "webp" | "heic" | "avif" | "gif" | "tiff" | "bmp" | "mp4" | "mov" | "mkv" | "webm" | "mp3" | "m4a" | "wav" | "flac" | "aac" | "ogg" | "zip" | "unknown";

/**
 * The formats a picture can be written in. HEIC is read only: writing it needs an HEVC encoder.
 */
export type Format = "jpg" | "png" | "webp" | "avif" | "tiff" | "bmp";

export type ImagesToPdfOptions = { page_size?: PageSize, margin_mm?: number, };

/**
 * The progress of one item, named by its index in the job.
 */
export type ItemProgress = { item: number, progress: Progress, };

/**
 * The state of one item; a failed item carries its error, so one broken file does not stop a
 * batch.
 */
export type ItemState = { "state": "queued" } | { "state": "running" } | { "state": "done", 
/**
 * Why a done item has no output: `not-smaller` when the result would not have been
 * lighter than the original, so none was kept. Absent otherwise.
 */
notice?: OpError, } | { "state": "failed", error: OpError, } | { "state": "cancelled" };

/**
 * A job as `list_jobs` returns it.
 */
export type Job = { id: string, tool_id: string, origin: JobOrigin, state: JobState, 
/**
 * Once the job is done: how many of its files could not be processed and were skipped
 * ("N of M skipped", M being `items.len()`). Zero until then, and for a job that failed or
 * was cancelled, whose items carry their own errors.
 */
skipped: number, items: Array<JobItem>, };

/**
 * Sent when a job ends with at least one item done; `skipped` is the number of items that
 * failed (see [`Job::skipped`]).
 */
export type JobDone = { job_id: string, skipped: number, };

/**
 * Sent when a job ends with no item done; each failed item carries its own error code.
 */
export type JobFailed = { job_id: string, };

export type JobItem = { path: string, 
/**
 * The size of the original in bytes, so the interface can show what a job saved.
 */
size: number, state: ItemState, 
/**
 * In a job that combines its files into one (merge), that output is on the first item.
 */
outputs: Array<Output>, };

/**
 * Sent when an item starts and when it ends.
 */
export type JobItemState = { job_id: string, item: number, state: ItemState, };

/**
 * Who started the job; assistant jobs are shown with an "Assistant" label in the queue.
 */
export type JobOrigin = "user" | "assistant";

/**
 * The latest progress of some items of a job, sent at most ten times a second per job.
 */
export type JobProgress = { job_id: string, items: Array<ItemProgress>, };

/**
 * The state of a job (ARCHITECTURE §5.3).
 */
export type JobState = "queued" | "running" | "done" | "failed" | "cancelled";

/**
 * Sent while the runtime downloads, a few times a second, and once complete.
 */
export type JsRuntimeProgress = { received_bytes: number, total_bytes: number, };

/**
 * The JavaScript runtime some sites need (DL-03), as the interface shows it before asking.
 */
export type JsRuntimeStatus = { 
/**
 * Set once installed; empty again once Settings → Storage removed it.
 */
installed_version: string | null, 
/**
 * The size of the download, shown before asking.
 */
download_bytes: number, 
/**
 * The space it takes once installed.
 */
installed_bytes: number, };

export type JsonValue = number | string | boolean | Array<JsonValue> | { [key in string]: JsonValue } | null;

export type MediaConvertOptions = { format?: VideoFormat, };

export type MediaDownloadOptions = { 
/**
 * `best-1080` (the default), `audio-only`, or the id of a height the video offers (`"720"`).
 */
quality?: string, };

export type MergeOptions = { 
/**
 * Each original becomes a bookmark named after its file, pointing at its first page.
 */
bookmarks?: boolean, };

export type Mode = "longest-side" | "width" | "height" | "percentage";

/**
 * An error code with its arguments, never a sentence: the interface translates it with Fluent,
 * the MCP server sends the English message.
 */
export type OpError = { code: string, args: { [key in string]: string }, };

/**
 * A file an item produced, under its final name.
 */
export type Output = { path: string, 
/**
 * In bytes, once written to disk.
 */
size: number, 
/**
 * The output is a copy of the original, because the operation could not make it smaller.
 */
kept_original: boolean, };

/**
 * The formats a page can be written in.
 */
export type PageImageFormat = "png" | "jpg" | "webp";

export type PageSize = "a4" | "letter" | "fit";

export type PdfCompressLevel = "light" | "recommended" | "strong";

export type PdfCompressOptions = { level?: PdfCompressLevel, };

export type PdfToImagesOptions = { format?: PageImageFormat, 
/**
 * Pixels per inch of the page.
 */
dpi?: number, 
/**
 * For JPG only: PNG and WEBP are written without loss.
 */
quality?: number, };

/**
 * How far an item is: a percentage from 0 to 100, or unknown when the tool cannot tell.
 */
export type Progress = { "type": "percent", "value": number } | { "type": "unknown" } | { "type": "downloading", "value": { percent: number, speed_bps: number | null, eta_seconds: number | null, } } | { "type": "finishing" };

export type ResizeOptions = { mode?: Mode, 
/**
 * Pixels for the side modes, a percentage for `percentage`.
 */
value?: number, do_not_enlarge?: boolean, 
/**
 * `null` writes the original format; HEIC and GIF are read only and become JPG.
 */
format?: Format | null, quality?: number, };

/**
 * How the job queue schedules an operation (ARCHITECTURE section 5.3).
 */
export type Resource = "cpu" | "media" | "network" | "ai";

/**
 * An absent field keeps its value. For `language` and `output_folder`, an explicit `null`
 * resets the choice, hence the double options.
 */
export type SettingsChanges = { language?: string | null, theme?: Theme | null, output_folder?: string | null, welcome_seen?: boolean | null, sidebar_collapsed?: boolean | null, download_reminder_seen?: boolean | null, 
/**
 * The app update version dismissed with Later, so it is not announced again (UPD-01).
 */
dismissed_update_version?: string | null, };

/**
 * `system_language` stays apart from the saved `language`, so the interface never sends the
 * system language back as a choice.
 */
export type SettingsView = { schema_version: number, language: string | null, system_language: string | null, theme: Theme, output_folder: string | null, welcome_seen: boolean, sidebar_collapsed: boolean, download_reminder_seen: boolean, dismissed_update_version: string | null, };

export type SplitOptions = { "mode": "every-page" } | { "mode": "pages", 
/**
 * One-based page numbers, in the order they appear in the result.
 */
pages: Array<number>, };

/**
 * One category and the space it uses. `bytes` is `u64` to match the interface's `number`.
 */
export type StorageCategory = { id: StorageCategoryId, bytes: number, removable: boolean, };

/**
 * The categories the Storage screen shows, in its order. Their ids are the interface's
 * `StorageCategoryId`; they never change once released.
 */
export type StorageCategoryId = "components" | "temporary" | "logs" | "job-history" | "assistant-activity" | "essential";

export type StorageUsage = { categories: Array<StorageCategory>, };

export type Theme = "system" | "light" | "dark";

export type ToolInfo = { id: string, accepts: Array<FileKind>, options_schema: unknown, resource: Resource, };

export type VideoCompressOptions = { preset?: VideoPreset, 
/**
 * The target size in decimal megabytes, read only by the `size` preset.
 */
size_mb?: number, };

export type VideoFormat = "mp4" | "mov" | "mkv" | "avi" | "webm";

/**
 * A ready-made compression recipe for what the video is for (ARCHITECTURE §8).
 */
export type VideoPreset = "message" | "email" | "size" | "lighter";
