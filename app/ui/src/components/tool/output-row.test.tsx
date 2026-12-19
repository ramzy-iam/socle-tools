import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/api'
import { useSettingsStore } from '@/lib/stores/settings'
import { renderApp, resetStores } from '@/test/render-app'
import { addPdfs, mockStartJob, openTool, startInput } from '@/test/tool-helpers'

const RESULTS = '/Users/amina/Results'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('JOB-04 criterion 1: by default results are saved next to the originals', () => {
  it('shows the default text and starts the job with no folder', async () => {
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    expect(screen.getByText('Saved next to the originals, never overwritten')).toBeTruthy()

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).outputFolder).toBeNull()
  })
})

describe('JOB-04 criterion 2: a folder chosen on the tool screen is used for that job', () => {
  it('applies the picked folder to that job and leaves Settings unchanged', async () => {
    vi.spyOn(api, 'pick_folder').mockResolvedValue(RESULTS)
    openTool('pdf', 'compress-pdf')
    await addPdfs()

    fireEvent.click(screen.getByRole('button', { name: 'Change' }))

    expect(await screen.findByText(`Saved in ${RESULTS}, never overwritten`)).toBeTruthy()

    const start = mockStartJob('done')
    fireEvent.click(screen.getByRole('button', { name: 'Compress 3 PDFs' }))

    await waitFor(() => {
      expect(start).toHaveBeenCalled()
    })
    expect(startInput(start).outputFolder).toBe(RESULTS)
    expect(useSettingsStore.getState().settings.outputFolder).toBeNull()
  })

  it('shows the folder chosen in Settings on the tool screen', async () => {
    resetStores({ outputFolder: RESULTS })
    renderApp('/tools/pdf/compress-pdf')

    expect(await screen.findByText(`Saved in ${RESULTS}, never overwritten`)).toBeTruthy()
  })

  it('keeps the current choice when the folder picker is cancelled', async () => {
    vi.spyOn(api, 'pick_folder').mockResolvedValue(null)
    openTool('pdf', 'compress-pdf')

    fireEvent.click(await screen.findByRole('button', { name: 'Change' }))

    await waitFor(() => {
      expect(api.pick_folder).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByText('Saved next to the originals, never overwritten')).toBeTruthy()
  })

  it('says so when the folder picker cannot open', async () => {
    vi.spyOn(api, 'pick_folder').mockRejectedValue('picker-failed')
    openTool('pdf', 'compress-pdf')

    fireEvent.click(await screen.findByRole('button', { name: 'Change' }))

    expect(await screen.findByText('Could not open the folder picker. Try again.')).toBeTruthy()
  })
})
