// Generated from the Rust commands and types by `pnpm bindings`. Do not edit by hand.

import { invoke } from '@tauri-apps/api/core';

export const commands = {
  classify_files: (paths: Array<string>) => invoke<Array<ClassifiedFile>>('classify_files', { paths }),
  open_third_party_licenses: () => invoke<null>('open_third_party_licenses'),
  open_logs_folder: () => invoke<null>('open_logs_folder'),
  get_settings: () => invoke<SettingsView>('get_settings'),
  set_settings: (changes: SettingsChanges) => invoke<SettingsView>('set_settings', { changes }),
  list_tools: () => invoke<Array<ToolInfo>>('list_tools'),
};

/**
 * One entry per path: its kind, or the error code that explains why it was not classified.
 */
export type ClassifiedFile = { path: string, kind: FileKind | null, error: string | null, };

/**
 * The options of a future operation; no real operation is registered yet. It is the example that
 * one struct with defaults gives both the JSON Schema and the TypeScript type.
 */
export type ConvertOptions = { quality?: number, keep_metadata?: boolean, format?: Format, };

export type FileKind = "pdf" | "jpeg" | "png" | "webp" | "heic" | "avif" | "gif" | "tiff" | "bmp" | "mp4" | "mov" | "mkv" | "webm" | "mp3" | "m4a" | "wav" | "zip" | "unknown";

export type Format = "jpeg" | "png";

/**
 * How the job queue schedules an operation (ARCHITECTURE section 5.3).
 */
export type Resource = "cpu" | "media" | "network" | "ai";

/**
 * An absent field keeps its value. For `language` and `output_folder`, an explicit `null`
 * resets the choice, hence the double options.
 */
export type SettingsChanges = { language?: string | null, theme?: Theme | null, output_folder?: string | null, welcome_seen?: boolean | null, sidebar_collapsed?: boolean | null, };

/**
 * `system_language` stays apart from the saved `language`, so the interface never sends the
 * system language back as a choice.
 */
export type SettingsView = { schema_version: number, language: string | null, system_language: string | null, theme: Theme, output_folder: string | null, welcome_seen: boolean, sidebar_collapsed: boolean, };

export type Theme = "system" | "light" | "dark";

export type ToolInfo = { id: string, accepts: Array<FileKind>, options_schema: unknown, resource: Resource, };
