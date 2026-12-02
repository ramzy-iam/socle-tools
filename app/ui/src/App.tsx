import { RouterProvider } from '@tanstack/react-router'
import { useEffect } from 'react'
import { appRouter, createAppRouter } from './app/router'
import { LocaleProvider } from './lib/i18n/LocaleProvider'
import { loadSettings } from './lib/stores/settings'

interface AppProps {
  router?: ReturnType<typeof createAppRouter>
}

export function App({ router = appRouter }: AppProps) {
  useEffect(() => {
    void loadSettings()
  }, [])

  return (
    <LocaleProvider>
      <RouterProvider router={router} />
    </LocaleProvider>
  )
}
