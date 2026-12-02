import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, resetStores } from '@/test/render-app'

const GREETING = /^(Good morning|Good afternoon|Good evening)$/

function dropFiles(...names: string[]): void {
  const files = names.map((name) => new File(['content'], name))
  fireEvent.drop(window, { dataTransfer: { files, types: ['Files'] } })
}

describe('START-04 criterion 1: dropping PDFs suggests PDF tools and opens one with the files', () => {
  it('suggests PDF tools for three PDFs and opens one with the three files', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    dropFiles('scan.pdf', 'report.pdf', 'invoice.pdf')

    expect(await screen.findByRole('heading', { name: 'What do you want to do?' })).toBeTruthy()
    expect(screen.getByText('3 files ready')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'For the 3 PDFs' })).toBeTruthy()

    fireEvent.click(screen.getByRole('link', { name: /Merge PDF/ }))

    expect(await screen.findByRole('heading', { name: 'Merge PDF' })).toBeTruthy()
    const notice = await screen.findByRole('status')
    expect(notice.textContent).toContain('3 files added to Merge PDF')

    fireEvent.click(screen.getByRole('button', { name: 'Back to What do you want to do?' }))
    expect(await screen.findByRole('heading', { name: 'What do you want to do?' })).toBeTruthy()
  })
})

describe('START-04 criterion 2: a mix of kinds suggests tools with the number of files', () => {
  it('suggests tools for each kind with the number of files concerned', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    dropFiles('sea.jpg', 'logo.png', 'phone.heic', 'clip.mp4', 'holiday.mov')

    expect(await screen.findByRole('heading', { name: 'What do you want to do?' })).toBeTruthy()
    expect(screen.getByText('3 images · 2 videos')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'For the 3 images' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'For the 2 videos' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Convert images/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Compress video/ })).toBeTruthy()
  })
})

describe('START-04 criterion 3: a file no tool supports says which kinds are supported', () => {
  it('says which kinds of files are supported', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: GREETING })

    dropFiles('notes.txt')

    expect(await screen.findByRole('heading', { name: 'What do you want to do?' })).toBeTruthy()
    expect(screen.getByText(/These files are not supported yet: notes\.txt/)).toBeTruthy()
    expect(screen.getByText(/Socle Tools opens PDFs, images, video and audio/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^For the/ })).toBeNull()
  })
})

describe('START-04 criterion 4: files dropped on a tool screen are added or skipped', () => {
  it('adds compatible files and lists incompatible ones as skipped', async () => {
    resetStores()
    renderApp('/tools/pdf/compress-pdf')
    await screen.findByRole('heading', { name: 'Compress PDF' })

    dropFiles('scan.pdf', 'report.pdf', 'photo.png')

    const notice = await screen.findByRole('status')
    expect(notice.textContent).toContain('2 files added to Compress PDF')
    expect(notice.textContent).toContain('1 skipped: photo.png')
  })
})
