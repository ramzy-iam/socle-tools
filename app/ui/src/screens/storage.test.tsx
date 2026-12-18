import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, type StorageCategory, type StorageCategoryId, type StorageUsage } from '@/lib/api/api'
import { renderApp, resetStores } from '@/test/render-app'

const MB = 1_000_000

const INITIAL: StorageCategory[] = [
  { id: 'components', bytes: 74 * MB, removable: true },
  { id: 'temporary', bytes: 41 * MB, removable: true },
  { id: 'logs', bytes: 16 * MB, removable: true },
  { id: 'job-history', bytes: 7 * MB, removable: true },
  { id: 'assistant-activity', bytes: 5 * MB, removable: true },
  { id: 'essential', bytes: 169 * MB, removable: false },
]

function snapshot(categories: StorageCategory[]): StorageUsage {
  return { categories: categories.map((category) => ({ ...category })) }
}

function stubbedStorage() {
  let current = snapshot(INITIAL)

  vi.spyOn(api, 'get_storage_usage').mockImplementation(() => Promise.resolve(snapshot(current.categories)))
  vi.spyOn(api, 'clear_storage').mockImplementation((category: StorageCategoryId) => {
    current = snapshot(
      current.categories.map((entry) =>
        entry.id === category && entry.removable ? { ...entry, bytes: 0 } : entry,
      ),
    )
    return Promise.resolve(snapshot(current.categories))
  })
  vi.spyOn(api, 'free_up_space').mockImplementation(() => {
    current = snapshot(current.categories.map((entry) => (entry.removable ? { ...entry, bytes: 0 } : entry)))
    return Promise.resolve(snapshot(current.categories))
  })
}

function rowOf(buttonName: string): HTMLElement {
  return screen.getByRole('button', { name: buttonName }).parentElement as HTMLElement
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('JOB-09 criterion 1: Storage lists each category with its size and the essential part as not removable', () => {
  it('lists temporary files, job history, logs, components and essential with their sizes', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    expect(await screen.findByText('Socle Tools uses 307 MB')).toBeTruthy()
    expect(screen.getByText(/138 MB can be freed/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Free up 138 MB' })).toBeTruthy()

    const sizes = ['74 MB', '41 MB', '16 MB', '7 MB', '169 MB']
    for (const size of sizes) {
      expect(screen.getByText(new RegExp(`^${size}$`))).toBeTruthy()
    }
    for (const name of [
      'Downloaded components',
      'Temporary files',
      'Technical logs',
      'Job history',
      'Socle Tools, its tools and your settings',
    ]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0)
    }

    expect(screen.getByText('Kept')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Clear Socle Tools, its tools and your settings' }),
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Clear Socle Tools, its tools and your settings' }),
    ).toBeNull()
  })
})

describe('JOB-09 criterion 2: Clear deletes only that category and updates its size', () => {
  it('clears temporary files alone and updates their size', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    await screen.findByText('Socle Tools uses 307 MB')
    expect(within(rowOf('Clear Temporary files')).getByText(/^41 MB$/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear Temporary files' }))

    await waitFor(() => {
      expect(within(rowOf('Clear Temporary files')).getByText(/^0 B$/)).toBeTruthy()
    })
    expect(api.clear_storage).toHaveBeenCalledWith('temporary')
    expect(within(rowOf('Clear Downloaded components')).getByText(/^74 MB$/)).toBeTruthy()
    expect(within(rowOf('Clear Technical logs')).getByText(/^16 MB$/)).toBeTruthy()
    expect(screen.getByText(/^169 MB$/)).toBeTruthy()
  })

  it('removes downloaded components alone', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    await screen.findByText('Socle Tools uses 307 MB')
    fireEvent.click(screen.getByRole('button', { name: 'Clear Downloaded components' }))

    await waitFor(() => {
      expect(within(rowOf('Clear Downloaded components')).getByText(/^0 B$/)).toBeTruthy()
    })
    expect(api.clear_storage).toHaveBeenCalledWith('components')
    expect(within(rowOf('Clear Temporary files')).getByText(/^41 MB$/)).toBeTruthy()
  })
})

describe('JOB-09 criterion 3: Free up space clears everything removable and shows the space recovered', () => {
  it('asks first, then clears every non-essential category and shows the space recovered', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    await screen.findByText('Socle Tools uses 307 MB')
    expect(within(rowOf('Clear Temporary files')).getByText(/^41 MB$/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Free up 138 MB' }))

    const dialog = screen.getByRole('dialog', { name: 'Free up 138 MB?' })
    expect(within(dialog).getByText(/Temporary files, logs, job history/)).toBeTruthy()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Free up' }))

    expect(await screen.findByText(/138 MB freed. Your files and results were not touched./)).toBeTruthy()
    expect(api.free_up_space).toHaveBeenCalledTimes(1)
    for (const button of ['Clear Temporary files', 'Clear Technical logs', 'Clear Job history']) {
      expect(within(rowOf(button)).getByText(/^0 B$/)).toBeTruthy()
    }
    expect(within(rowOf('Clear Downloaded components')).getByText(/^0 B$/)).toBeTruthy()
    expect(screen.getByText('Socle Tools uses 169 MB')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('a refused clear shows its message', () => {
  it('shows the translated reason the backend gives instead of swallowing it', async () => {
    stubbedStorage()
    vi.mocked(api.clear_storage).mockRejectedValueOnce('storage-failed')
    resetStores()
    renderApp('/settings/storage')

    await screen.findByText('Socle Tools uses 307 MB')
    fireEvent.click(screen.getByRole('button', { name: 'Clear Technical logs' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Some files could not be removed. Try again, or restart the app.')
    expect(within(rowOf('Clear Technical logs')).getByText(/^16 MB$/)).toBeTruthy()
  })
})

describe('START-15 criterion 5: sizes use the aligned figures of file rows', () => {
  it('shows storage sizes with tabular figures, not monospace', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    await screen.findByText('Socle Tools uses 307 MB')
    const size = within(rowOf('Clear Temporary files')).getByText(/^41 MB$/)
    expect(size.className).toContain('tabular-nums')
    expect(size.className).not.toContain('font-mono')
  })
})

describe('DL-03 criterion 3: the downloaded component is listed in Storage and can be removed', () => {
  it('lists the extra part under components and removes it', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    await screen.findByText('Socle Tools uses 307 MB')
    const row = rowOf('Clear Downloaded components')
    expect(within(row).getByText('Downloaded components')).toBeTruthy()
    expect(within(row).getByText(/^74 MB$/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear Downloaded components' }))

    await waitFor(() => {
      expect(within(rowOf('Clear Downloaded components')).getByText(/^0 B$/)).toBeTruthy()
    })
    expect(api.clear_storage).toHaveBeenCalledWith('components')
  })
})

describe('JOB-09 criterion 4: files and results are never deleted', () => {
  it('keeps the promise visible and only calls the storage commands', async () => {
    stubbedStorage()
    const pickFiles = vi.spyOn(api, 'pick_files')
    const reveal = vi.spyOn(api, 'reveal_in_folder')
    resetStores()
    renderApp('/settings/storage')

    expect(
      await screen.findByText(/Your files and results are not counted and are never touched/),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Free up 138 MB' }))
    fireEvent.click(screen.getByRole('button', { name: 'Free up' }))

    expect(await screen.findByText(/138 MB freed\. Your files and results were not touched\./)).toBeTruthy()
    expect(pickFiles).not.toHaveBeenCalled()
    expect(reveal).not.toHaveBeenCalled()
  })
})

describe('NO-MCP: AI assistants are not part of the app', () => {
  it('NO-MCP criterion 4: Rust reporting assistant activity does not show it in Storage', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')

    expect(await screen.findByText('Socle Tools uses 307 MB')).toBeTruthy()
    expect(screen.queryByText('Assistant activity')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear Assistant activity' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Free up 138 MB' }))
    const dialog = screen.getByRole('dialog', { name: 'Free up 138 MB?' })
    expect(dialog.textContent).not.toContain('assistant')
  })
})

describe('START-16 criterion 3: clearing shows a toast that closes on its own or with its button', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the freed size as a toast, closing after five seconds and with its button', async () => {
    stubbedStorage()
    resetStores()
    renderApp('/settings/storage')
    await act(async () => {})

    expect(screen.getByText('Socle Tools uses 307 MB')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear Temporary files' }))
    await act(async () => {})

    const toast = screen.getByRole('status')
    expect(within(toast).getByText(/41 MB freed\. Your files and results were not touched\./)).toBeTruthy()
    expect(within(toast).getByRole('button', { name: 'Close' })).toBeTruthy()

    // The close button dismisses it at once.
    fireEvent.click(within(toast).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('status')).toBeNull()

    // A second clear dismisses itself after five seconds.
    fireEvent.click(screen.getByRole('button', { name: 'Clear Downloaded components' }))
    await act(async () => {})
    expect(screen.getByRole('status')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
