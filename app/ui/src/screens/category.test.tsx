import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, resetStores } from '@/test/render-app'

function toolHrefs(categoryId: string): (string | null)[] {
  const prefix = `/tools/${categoryId}/`
  return screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'))
    .filter((href) => href?.startsWith(prefix))
}

const CATEGORIES = [
  {
    id: 'pdf',
    title: 'PDF',
    tools: ['merge-pdf', 'split-pdf', 'compress-pdf', 'pdf-images', 'images-pdf'],
  },
  {
    id: 'images',
    title: 'Images',
    tools: ['convert-images', 'compress-images', 'resize-images'],
  },
  {
    id: 'video',
    title: 'Video and audio',
    tools: ['convert-video', 'compress-video', 'extract-audio', 'convert-audio', 'download-video'],
  },
] as const

describe('UI-CATEGORY criterion 1: a category page lists its tools', () => {
  it('shows the title and one card per tool in sidebar order', async () => {
    for (const category of CATEGORIES) {
      resetStores()
      const { unmount } = renderApp(`/tools/${category.id}`)

      expect(await screen.findByRole('heading', { name: category.title })).toBeTruthy()
      expect(toolHrefs(category.id)).toEqual(category.tools.map((tool) => `/tools/${category.id}/${tool}`))

      unmount()
    }
  })
})

describe('UI-CATEGORY criterion 2: a card opens the tool and Back names the category', () => {
  it('opens the tool screen from a card and returns to the category with Back', async () => {
    resetStores()
    renderApp('/tools/images')

    const card = await screen.findByRole('link', { name: /Convert images/ })
    expect(card.getAttribute('href')).toBe('/tools/images/convert-images')

    fireEvent.click(card)

    expect(await screen.findByRole('heading', { name: 'Convert images' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Images' }))
    expect(await screen.findByRole('heading', { name: 'Images' })).toBeTruthy()
  })
})

describe('START-15 criterion 3: Download video opens from Home and from a tool list', () => {
  it('opens the screen from Save a video from a link and from Download video', async () => {
    resetStores()
    const home = renderApp('/')

    fireEvent.click(await screen.findByRole('link', { name: 'Save a video or a sound from a link' }))
    expect(await screen.findByRole('heading', { name: 'Download media' })).toBeTruthy()
    home.unmount()

    resetStores()
    renderApp('/tools/video')
    fireEvent.click(await screen.findByRole('link', { name: /Download media/ }))
    expect(await screen.findByRole('heading', { name: 'Download media' })).toBeTruthy()
  })
})

describe('UI-CATEGORY criterion 3: later-version tools do not appear', () => {
  it('leaves out the tools planned for later versions', async () => {
    const laterTools = {
      pdf: /Rotate PDF|Protect PDF|Sign PDF/,
      images: /Crop images|Remove background/,
      video: /Trim a clip/,
    } as const

    for (const category of CATEGORIES) {
      resetStores()
      const { unmount } = renderApp(`/tools/${category.id}`)
      await screen.findByRole('heading', { name: category.title })

      expect(toolHrefs(category.id)).toHaveLength(category.tools.length)
      expect(screen.queryByRole('link', { name: laterTools[category.id] })).toBeNull()

      unmount()
    }
  })
})
