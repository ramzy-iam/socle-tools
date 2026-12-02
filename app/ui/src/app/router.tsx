import { createBrowserHistory, createRouter } from '@tanstack/react-router'
import { routeTree } from './routes'

export function createAppRouter(history = createBrowserHistory()) {
  return createRouter({ routeTree, history })
}

export const appRouter = createAppRouter()

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof appRouter
  }
}
