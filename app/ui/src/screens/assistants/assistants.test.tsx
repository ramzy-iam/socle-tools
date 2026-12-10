import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { renderApp, resetStores } from '@/test/render-app'

async function openAssistants(): Promise<void> {
  resetStores()
  renderApp('/assistants')
  await screen.findByRole('heading', { name: 'AI assistants' })
  fireEvent.click(screen.getByRole('switch', { name: 'Allow AI assistants' }))
  await screen.findByRole('heading', { name: 'Assistants' })
}

async function connectClaude(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Connect Claude Desktop' }))
  const confirm = await screen.findByRole('button', { name: 'Add to Claude Desktop' })
  await waitFor(() => {
    expect((confirm as HTMLButtonElement).disabled).toBe(false)
  })
  fireEvent.click(confirm)
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: 'Connect Claude Desktop' })).toBeNull()
  })
  expect(await screen.findByRole('button', { name: 'Claude Desktop options' })).toBeTruthy()
  expect(screen.getByText('Asks before downloading')).toBeTruthy()
}

async function openPermissions(): Promise<void> {
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Claude Desktop options' }), {
    button: 0,
    ctrlKey: false,
  })
  fireEvent.click(await screen.findByRole('menuitem', { name: /^Permissions/ }))
  await screen.findByRole('dialog', { name: 'Claude Desktop permissions' })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('criterion MCP-01: AI assistants stay off until the user turns them on', () => {
  it('is off on a new install and explains what assistants can do once turned on', async () => {
    resetStores()
    renderApp('/assistants')
    await screen.findByRole('heading', { name: 'AI assistants' })

    const toggle = screen.getByRole('switch', { name: 'Allow AI assistants' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/Nothing can use Socle Tools until you turn this on/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Assistants' })).toBeNull()

    fireEvent.click(toggle)

    expect(screen.getByRole('switch', { name: 'Allow AI assistants' }).getAttribute('aria-checked')).toBe(
      'true',
    )
    expect(await screen.findByRole('heading', { name: 'Assistants' })).toBeTruthy()
    expect(screen.getByText(/They can compress, convert, merge or download files/)).toBeTruthy()
    expect(screen.getByText(/Online assistants receive the results they ask for/)).toBeTruthy()
    expect(screen.getByText('Claude Desktop')).toBeTruthy()
  })
})

describe('criterion MCP-02: connect an assistant in one click', () => {
  it('lists connected, available and missing assistants, then writes the entry it showed', async () => {
    await openAssistants()

    expect(screen.getByText('Claude Desktop')).toBeTruthy()
    expect(screen.getByText('VS Code')).toBeTruthy()
    expect(screen.getByText('Cursor')).toBeTruthy()
    expect(screen.getAllByText('Not connected')).toHaveLength(6)
    expect(screen.getByText('Not installed on this computer')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Connect Cursor' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows the logo of each product with its name, and a neutral icon for the others', async () => {
    await openAssistants()

    for (const name of ['Claude Desktop', 'Claude Code', 'Codex', 'Antigravity', 'OpenCode']) {
      const logo = screen.getByRole('img', { name })
      expect(logo.getAttribute('src')).toContain('svg')
    }
    expect(screen.queryByRole('img', { name: 'VS Code' })).toBeNull()
    expect(screen.queryByRole('img', { name: 'Cursor' })).toBeNull()
  })

  it('writes the entry it showed when the user connects VS Code', async () => {
    await openAssistants()

    fireEvent.click(screen.getByRole('button', { name: 'Connect VS Code' }))
    const dialog = await screen.findByRole('dialog', { name: 'Connect VS Code' })
    expect(dialog.textContent).toContain('~/.config/Code/User/mcp.json')
    expect(dialog.textContent).toContain('socle-tools')
    expect(dialog.textContent).toContain('--mcp')

    const confirm = await screen.findByRole('button', { name: 'Add to VS Code' })
    await waitFor(() => {
      expect((confirm as HTMLButtonElement).disabled).toBe(false)
    })
    fireEvent.click(confirm)

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Connect VS Code' })).toBeNull()
    })
    expect(await screen.findByText('Connected')).toBeTruthy()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'VS Code options' }), {
      button: 0,
      ctrlKey: false,
    })
    expect(await screen.findByRole('menuitem', { name: /^Permissions/ })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Disconnect' })).toBeTruthy()
  })
})

describe('criterion MCP-03: choose the folders an assistant can use', () => {
  it('adds and removes an allowed folder', async () => {
    await openAssistants()

    expect(screen.getByText('No folder yet. Add one so assistants can work on your files.')).toBeTruthy()

    vi.spyOn(api, 'pick_folder').mockResolvedValue('~/Documents/Work')
    fireEvent.click(screen.getByRole('button', { name: 'Add a folder' }))

    expect(await screen.findByText('~/Documents/Work')).toBeTruthy()
    expect(screen.getByText('1 folder')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Remove ~/Documents/Work' }))

    await waitFor(() => {
      expect(screen.queryByText('~/Documents/Work')).toBeNull()
    })
    expect(screen.getByText('0 folders')).toBeTruthy()
  })
})

describe('criterion MCP-06: confirm a download asked by an assistant', () => {
  it('shows the link and asks Allow or Not now while the assistant waits', async () => {
    resetStores()
    await api.set_mcp_enabled(true)
    await api.connect_assistant('claude-desktop')
    renderApp('/')
    await screen.findByRole('heading', { name: 'Drop your files here' })

    act(() => {
      mockApi.simulateAssistantRequest({ url: 'https://example.com/watch?v=42' })
    })

    const dialog = await screen.findByRole('dialog', {
      name: 'Claude wants to download a video',
    })
    expect(dialog.textContent).toContain('https://example.com/watch?v=42')

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    const [latest] = await api.list_assistant_activity()
    expect(latest?.result).toBe('refused')
  })

  it('refuses the call when no answer comes within two minutes', async () => {
    resetStores()
    await api.set_mcp_enabled(true)
    await api.connect_assistant('claude-desktop')
    renderApp('/')
    await screen.findByRole('heading', { name: 'Drop your files here' })

    vi.useFakeTimers()
    act(() => {
      mockApi.simulateAssistantRequest()
    })
    expect(screen.getByRole('dialog')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(120_000)
    })
    vi.useRealTimers()

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    await waitFor(async () => {
      const [latest] = await api.list_assistant_activity()
      expect(latest?.result).toBe('refused')
    })
  })

  it('closes only the request dialog on Escape when another dialog is open under it', async () => {
    await openAssistants()
    await connectClaude()
    await openPermissions()

    act(() => {
      mockApi.simulateAssistantRequest()
    })
    const request = await screen.findByRole('dialog', {
      name: 'Claude wants to download a video',
    })

    fireEvent.keyDown(request, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Claude wants to download a video' })).toBeNull()
    })
    expect(screen.getByRole('dialog', { name: 'Claude Desktop permissions' })).toBeTruthy()
  })
})

describe('criterion MCP-07: see what assistants did', () => {
  it('opens collapsed with a 30-day summary, shows every result and clears the log', async () => {
    await openAssistants()

    const details = screen.getByText('Activity').closest('details')
    expect(details?.open).toBe(false)
    expect(details?.querySelector('summary')?.textContent).toContain('last 30 days · 3 actions')
    expect(details?.querySelector('summary')?.textContent).toContain('Kept on this computer only')

    fireEvent.click(screen.getByText('Activity'))
    expect(details?.open).toBe(true)

    expect(await screen.findByRole('columnheader', { name: 'Time' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Assistant' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Action' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Result' })).toBeTruthy()
    expect(screen.getByText('Compress PDF · 3 files')).toBeTruthy()
    expect(screen.getByText('Refused · folder not allowed')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))

    expect(await screen.findByText('Nothing yet. Every action an assistant takes appears here.')).toBeTruthy()
    expect(screen.queryByText('Refused · folder not allowed')).toBeNull()
    expect(details?.querySelector('summary')?.textContent).toContain('last 30 days · 0 actions')
  })

  it('leaves entries older than 30 days out of the log', async () => {
    resetStores()
    const recent = await api.list_assistant_activity()
    const old = {
      id: 'old-entry',
      at: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(),
      assistantId: 'claude-desktop',
      toolId: 'merge-pdf',
      paths: [],
      result: 'done' as const,
      reason: null,
      sizeBytes: null,
    }
    vi.spyOn(api, 'list_assistant_activity').mockResolvedValue([old, ...recent])

    renderApp('/assistants')
    await screen.findByRole('heading', { name: 'AI assistants' })
    fireEvent.click(screen.getByRole('switch', { name: 'Allow AI assistants' }))

    expect(await screen.findByText(/last 30 days · 3 actions/)).toBeTruthy()
    expect(screen.queryByText(/last 30 days · 4 actions/)).toBeNull()
  })
})

describe('criterion MCP-09: choose what each assistant may do without asking', () => {
  it('shows the access and offers Ask first or Full access with a switch per kind', async () => {
    await openAssistants()
    await connectClaude()
    await openPermissions()

    expect(screen.getByRole('radio', { name: /^Ask first/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /^Full access/ }).getAttribute('aria-checked')).toBe('false')
    const files = screen.getByRole('switch', { name: 'Work on files in allowed folders' })
    const downloads = screen.getByRole('switch', { name: 'Download from the internet' })
    expect(files.getAttribute('aria-checked')).toBe('true')
    expect(downloads.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(downloads)
    expect(downloads.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /^Full access/ }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('Full access')).toBeTruthy()

    await openPermissions()
    fireEvent.click(screen.getByRole('radio', { name: /^Ask first/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(await screen.findByText('Asks before downloading')).toBeTruthy()
  })

  it('moves through Ask first and Full access with the arrow keys', async () => {
    await openAssistants()
    await connectClaude()
    await openPermissions()

    const ask = screen.getByRole('radio', { name: /^Ask first/ })
    const full = screen.getByRole('radio', { name: /^Full access/ })
    ask.focus()

    fireEvent.keyDown(ask, { key: 'ArrowRight' })
    expect(full.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(full)
    expect(full.getAttribute('tabindex')).toBe('0')
    expect(ask.getAttribute('tabindex')).toBe('-1')

    fireEvent.keyDown(full, { key: 'ArrowRight' })
    expect(ask.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(ask)

    fireEvent.keyDown(ask, { key: 'ArrowLeft' })
    expect(full.getAttribute('aria-checked')).toBe('true')
  })

  it('shows a kind added by a later version, asking first by default', async () => {
    resetStores()
    vi.spyOn(api, 'list_permission_kinds').mockResolvedValue(['process-files', 'download', 'install-module'])
    renderApp('/assistants')
    await screen.findByRole('heading', { name: 'AI assistants' })
    fireEvent.click(screen.getByRole('switch', { name: 'Allow AI assistants' }))

    await connectClaude()
    await openPermissions()

    const added = screen.getByRole('switch', { name: 'Another kind of action' })
    expect(added.getAttribute('aria-checked')).toBe('false')
  })

  it('keeps the permissions of each assistant separate', async () => {
    resetStores()
    await api.set_mcp_enabled(true)
    await api.connect_assistant('claude-desktop')
    await api.connect_assistant('vs-code')
    await api.set_assistant_permissions('claude-desktop', {
      'process-files': true,
      download: true,
    })
    renderApp('/assistants')
    await screen.findByRole('heading', { name: 'AI assistants' })

    expect(await screen.findByText('Full access')).toBeTruthy()
    expect(screen.getByText('Asks before downloading')).toBeTruthy()
  })

  it('grants a kind without asking when the user ticks the box on a request', async () => {
    resetStores()
    await api.set_mcp_enabled(true)
    await api.connect_assistant('claude-desktop')
    renderApp('/')
    await screen.findByRole('heading', { name: 'Drop your files here' })

    act(() => {
      mockApi.simulateAssistantRequest()
    })
    fireEvent.click(await screen.findByRole('checkbox', { name: /Always allow this from Claude/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    const claude = (await api.list_assistants()).find((assistant) => assistant.id === 'claude-desktop')
    expect(claude?.permissions.download).toBe(true)
  })
})

describe('criterion 4: the suite stays stable across full runs', () => {
  it('closes the connect dialog before the connected row becomes reachable', async () => {
    await openAssistants()

    fireEvent.click(screen.getByRole('button', { name: 'Connect Claude Desktop' }))
    const confirm = await screen.findByRole('button', { name: 'Add to Claude Desktop' })
    await waitFor(() => {
      expect((confirm as HTMLButtonElement).disabled).toBe(false)
    })
    fireEvent.click(confirm)

    // The row turns connected one render before the modal closes; while the
    // dialog is open the rest of the page is aria-hidden, so a role query must
    // wait for the close instead of reading that in-between render.
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Connect Claude Desktop' })).toBeNull()
    })
    expect(screen.getByRole('button', { name: 'Claude Desktop options' })).toBeTruthy()
  })
})
