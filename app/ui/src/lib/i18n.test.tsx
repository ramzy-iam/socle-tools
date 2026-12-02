import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, resetStores } from '@/test/render-app'
import { createTranslator, negotiateLocale } from './i18n/messages'

describe('criterion 4: French is French, other languages fall back to English', () => {
  it('picks French for a French system and English for an unsupported language', () => {
    expect(negotiateLocale(['fr-FR', 'fr'])).toBe('fr')
    expect(negotiateLocale(['de-DE', 'de'])).toBe('en')
    expect(negotiateLocale([])).toBe('en')
  })

  it('shows every visible text in French and sets lang and dir on the page', async () => {
    resetStores({ language: 'fr' })
    renderApp('/')

    expect(await screen.findByRole('link', { name: 'Accueil' })).toBeTruthy()
    expect(screen.getByRole('link', { name: "File d'attente" })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Paramètres' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /^(Bonjour|Bon après-midi|Bonsoir)$/ })).toBeTruthy()
    expect(document.documentElement.lang).toBe('fr')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('opens in French when the system language is French and no choice is saved', async () => {
    resetStores({ systemLanguage: 'fr' })
    renderApp('/')

    expect(await screen.findByRole('link', { name: 'Accueil' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /^(Bonjour|Bon après-midi|Bonsoir)$/ })).toBeTruthy()
  })
})

describe('criterion 2: a key present in English and missing from French shows the English text', () => {
  it('shows the English text when the app runs in French', () => {
    const translator = createTranslator('fr', {
      fr: "nav-queue = File d'attente",
      en: 'nav-queue = Queue\nnav-home = Home',
    })

    expect(translator.locale).toBe('fr')
    expect(translator.t('nav-home')).toBe('Home')
    expect(translator.t('nav-queue')).toBe("File d'attente")
  })
})
