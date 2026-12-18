import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { renderApp, resetStores } from '@/test/render-app'

describe('About', () => {
  it('shows the lockup, the version and the licence, and opens the source code', async () => {
    const open = vi.spyOn(api, 'open_external').mockResolvedValue(undefined)
    resetStores()
    renderApp('/settings/about')

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Socle Tools' })).toBeTruthy()
    expect(await screen.findByText('Version 0.1.0')).toBeTruthy()
    expect(screen.getByText('Free and open source software under the GPL-3.0. Made by Socle.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Source code' }))
    expect(open).toHaveBeenCalledWith('https://github.com/ramzy-iam/socle-tools')

    open.mockRestore()
  })

  it('DL-10: About shows the version of the download part in use', async () => {
    resetStores()
    renderApp('/settings/about')

    expect(await screen.findByText('Download support: version 2026.12.01')).toBeTruthy()
  })

  it('FEED-04: the Report a problem button opens a prefilled issue', async () => {
    const open = vi.spyOn(api, 'open_external').mockResolvedValue(undefined)
    resetStores()
    renderApp('/settings/about')
    await screen.findByRole('heading', { name: 'Settings' })

    fireEvent.click(await screen.findByRole('button', { name: 'Report a problem' }))

    await waitFor(() => {
      expect(open).toHaveBeenCalledOnce()
    })
    const reportUrl = String(open.mock.calls[0][0])
    expect(reportUrl).toContain('/issues/new?template=bug_report.yml')
    expect(reportUrl).toContain('version=0.1.0')
    expect(reportUrl).toContain(`system=${encodeURIComponent('windows x86_64')}`)
    expect(reportUrl).not.toContain('body=')

    open.mockRestore()
  })

  it('FEED-04: Copy diagnostic info copies the version, the system and the recent logs', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    resetStores()
    renderApp('/settings/about')
    await screen.findByRole('heading', { name: 'Settings' })
    await screen.findByText('Version 0.1.0')

    fireEvent.click(await screen.findByRole('button', { name: 'Copy diagnostic info' }))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledOnce()
    })
    const copied = String(writeText.mock.calls[0][0])
    expect(copied).toContain('0.1.0')
    expect(copied).toContain('windows x86_64')
    expect(copied).toContain('line 1')
    expect(copied).toContain('line 3')
    expect(await screen.findByText('Copied')).toBeTruthy()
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

  it('UPD-01: Check for updates says when there is the latest version', async () => {
    resetStores()
    renderApp('/settings/about')
    await screen.findByRole('heading', { name: 'Settings' })

    fireEvent.click(await screen.findByRole('button', { name: 'Check for updates' }))

    expect(await screen.findByText('You have the latest version.')).toBeTruthy()
  })

  it('UPD-01: the update check sits on the version line, and is the only button of that card', async () => {
    resetStores()
    renderApp('/settings/about')

    const version = await screen.findByText('Version 0.1.0')
    const line = version.parentElement?.parentElement as HTMLElement
    expect(within(line).getByRole('button', { name: 'Check for updates' })).toBeTruthy()

    const card = line.closest('section') as HTMLElement
    const buttons = within(card).getAllByRole('button')
    const outlined = buttons.filter((button) => button.className.includes('border'))
    expect(outlined.map((button) => button.textContent)).toEqual(['Check for updates'])
  })

  it('FEED-05 criteria 1 and 2: Send by email opens a message with the version and the system', async () => {
    const email = vi.spyOn(api, 'open_email_report').mockResolvedValue(undefined)
    resetStores()
    renderApp('/settings/about')

    expect(await screen.findByText('No GitHub account?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send by email' }))

    await waitFor(() => {
      expect(email).toHaveBeenCalledOnce()
    })
    const [subject, body] = email.mock.calls[0]
    expect(subject).toBe('Socle Tools 0.1.0: a problem')
    expect(body).toContain('Version: 0.1.0')
    expect(body).toContain('System: windows x86_64')
    expect(body).not.toContain('Error code')
    email.mockRestore()
  })
})
