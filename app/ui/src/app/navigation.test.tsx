import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, resetStores } from '@/test/render-app'

const HOME_HEADING = /^Home$/

describe('criterion 2: Back returns to the previous screen and names it', () => {
  it('returns to the previous screen and names it', async () => {
    resetStores()
    const { router } = renderApp('/')
    await screen.findByRole('heading', { name: HOME_HEADING })

    await act(async () => {
      await router.navigate({
        to: '/tools/$categoryId/$toolId',
        params: { categoryId: 'pdf', toolId: 'compress-pdf' },
      })
    })
    await screen.findByRole('heading', { name: 'Compress PDF' })

    const back = screen.getByRole('button', { name: 'Back to Home' })
    expect(back.textContent).toContain('Home')

    fireEvent.click(back)

    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeTruthy()
  })

  it('keeps going back through the screens already visited', async () => {
    resetStores()
    const { router } = renderApp('/')
    await screen.findByRole('heading', { name: HOME_HEADING })

    await act(async () => {
      await router.navigate({
        to: '/tools/$categoryId',
        params: { categoryId: 'pdf' },
      })
    })
    await screen.findByRole('heading', { name: 'PDF' })

    await act(async () => {
      await router.navigate({
        to: '/tools/$categoryId/$toolId',
        params: { categoryId: 'pdf', toolId: 'merge-pdf' },
      })
    })
    await screen.findByRole('heading', { name: 'Merge PDF' })

    fireEvent.click(screen.getByRole('button', { name: 'Back to PDF' }))
    expect(await screen.findByRole('heading', { name: 'PDF' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeTruthy()
  })

  it('shows no Back button on Home', async () => {
    resetStores()
    renderApp('/')
    await screen.findByRole('heading', { name: HOME_HEADING })

    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull()
  })
})
