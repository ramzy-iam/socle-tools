import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { renderApp, resetStores } from '@/test/render-app'

describe('About', () => {
  it('shows the lockup, the version and the licence, and opens the source code and a prefilled report', async () => {
    const open = vi.spyOn(api, 'open_external').mockResolvedValue(undefined)
    resetStores()
    renderApp('/settings/about')

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Socle Tools' })).toBeTruthy()
    expect(await screen.findByText('Version 0.1.0')).toBeTruthy()
    expect(screen.getByText('Free and open source software under the GPL-3.0. Made by Socle.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Source code' }))
    expect(open).toHaveBeenCalledWith('https://github.com/ramzy-iam/socle-tools')

    fireEvent.click(screen.getByRole('button', { name: 'Report a problem' }))
    const reportUrl = String(open.mock.calls[1][0])
    expect(reportUrl).toContain('/issues/new?body=')
    const body = decodeURIComponent(reportUrl.split('body=')[1])
    expect(body).toContain('Socle Tools 0.1.0')
    expect(body).toContain(navigator.userAgent)

    open.mockRestore()
  })

  it('FND-10 criterion 2: the Open logs folder button opens the logs folder', async () => {
    const openLogs = vi.spyOn(api, 'open_logs_folder').mockResolvedValue(undefined)
    resetStores()
    renderApp('/settings/about')

    fireEvent.click(await screen.findByRole('button', { name: 'Open logs folder' }))

    expect(openLogs).toHaveBeenCalledOnce()
    openLogs.mockRestore()
  })

  it('FND-09 criterion 2: the Third-party licences button opens the bundled licences', async () => {
    const openLicences = vi.spyOn(api, 'open_third_party_licenses').mockResolvedValue(undefined)
    resetStores()
    renderApp('/settings/about')

    fireEvent.click(await screen.findByRole('button', { name: 'Third-party licences' }))

    expect(openLicences).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).toBeNull()
    openLicences.mockRestore()
  })

  it('FND-09 criterion 2: when the licences cannot be opened, About says so', async () => {
    const openLicences = vi.spyOn(api, 'open_third_party_licenses').mockRejectedValue('tool-missing')
    resetStores()
    renderApp('/settings/about')

    fireEvent.click(await screen.findByRole('button', { name: 'Third-party licences' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'A part of the app is missing. Reinstall Socle Tools, then try again.',
    )
    openLicences.mockRestore()
  })
})
