import type {
  ClassifiedFile as ClassifiedFileBinding,
  FileKind as EngineFileKind,
  SettingsChanges as SettingsChangesBinding,
  SettingsView as SettingsViewBinding,
  ToolInfo,
} from '../bindings'
import { commands } from '../bindings'
import type { AppApi, ClassifiedFile, FileKind, Settings, SettingsChanges, ToolDescriptor } from './api'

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

// Inside Tauri the commands the Rust core has go to the generated bindings; the
// fallback keeps answering everything the backend does not have yet.
export function createTauriApi(fallback: AppApi): AppApi {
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

    async get_settings(): Promise<Settings> {
      return toSettings(await commands.get_settings())
    },

    async set_settings(changes: SettingsChanges): Promise<Settings> {
      return toSettings(await commands.set_settings(toSettingsChanges(changes)))
    },

    async open_logs_folder(): Promise<void> {
      await commands.open_logs_folder()
    },

    async open_third_party_licenses(): Promise<void> {
      await commands.open_third_party_licenses()
    },
  }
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
