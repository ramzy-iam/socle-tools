import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { api } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { useAppUpdateStore } from '@/lib/stores/app-update'
import { resetStores, renderApp } from '@/test/render-app'

// The row reads "Update" then the version, in two spans.
const UPDATE_ROW = /^Update\s*0\.2\.0$/

async function announceUpdate(): Promise<void> {
  mockApi.simulateAppUpdate()
  const update = await api.check_app_update()
  if (!update) {
    throw new Error('the mock should report an update')
  }
  useAppUpdateStore.getState().announce(update)
}

describe('UPD-01: the sidebar announces an update', () => {
  it('shows the update row with its version and opens the dialog', async () => {
    resetStores()
    await announceUpdate()
    renderApp('/')

    const line = await screen.findByRole('button', { name: UPDATE_ROW })
    expect(line).toBeTruthy()

    fireEvent.click(line)

    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Socle Tools 0.2.0 is available')).toBeTruthy()
  })

  it('Later hides the row until a newer version is published', async () => {
    resetStores()
    await announceUpdate()
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: UPDATE_ROW }))
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }))

    expect(screen.queryByRole('button', { name: UPDATE_ROW })).toBeNull()
  })
})

describe('UPD-07: the update downloads then offers to restart', () => {
  it('Update shows progress then Restart to update', async () => {
    resetStores()
    mockApi.simulateAppUpdate({ steps: 2, stepMs: 5 })
    const update = await api.check_app_update()
    if (!update) {
      throw new Error('the mock should report an update')
    }
    useAppUpdateStore.getState().announce(update)
    renderApp('/')

    fireEvent.click(await screen.findByRole('button', { name: UPDATE_ROW }))
    fireEvent.click(await screen.findByRole('button', { name: 'Update' }))

    expect(await screen.findByRole('progressbar', { name: 'Downloading the update' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Restart to update' })).toBeTruthy()
  })
})
