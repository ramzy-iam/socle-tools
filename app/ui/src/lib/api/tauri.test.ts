import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import type { ClassifiedFile, ConvertOptions, Format, SettingsView, ToolInfo } from '../bindings'
import { createApi } from './api'
import { createMockApi, mockApi } from './mock'
import { createTauriApi } from './tauri'

const { commands } = vi.hoisted(() => ({
  commands: {
    list_tools: vi.fn(),
    classify_files: vi.fn(),
    get_settings: vi.fn(),
    set_settings: vi.fn(),
    open_logs_folder: vi.fn(),
    open_third_party_licenses: vi.fn(),
  },
}))

vi.mock('../bindings', () => ({ commands }))

const USED_COMMANDS = [
  'list_tools',
  'classify_files',
  'get_settings',
  'set_settings',
  'open_logs_folder',
  'open_third_party_licenses',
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
    commands.open_third_party_licenses.mockResolvedValue(null)
    const api = createTauriApi(createMockApi())

    await api.list_tools()
    await api.classify_files(['/home/you/a.pdf'])
    await api.get_settings()
    await api.set_settings({ theme: 'dark' })
    await api.open_logs_folder()
    await api.open_third_party_licenses()

    expect(commands.list_tools).toHaveBeenCalledOnce()
    expect(commands.classify_files).toHaveBeenCalledWith(['/home/you/a.pdf'])
    expect(commands.get_settings).toHaveBeenCalledOnce()
    expect(commands.set_settings).toHaveBeenCalledWith({ theme: 'dark' })
    expect(commands.open_logs_folder).toHaveBeenCalledOnce()
    expect(commands.open_third_party_licenses).toHaveBeenCalledOnce()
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
    const options: ConvertOptions = { quality: 75, keep_metadata: false, format: 'jpeg' }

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
