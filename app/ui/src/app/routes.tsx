import { createRootRoute, createRoute } from '@tanstack/react-router'
import { AppShell } from '@/components/shell/app-shell'
import { AboutScreen } from '@/screens/about'
import { AssistantsScreen } from '@/screens/assistants'
import { BrowseScreen } from '@/screens/browse'
import { CategoryScreen } from '@/screens/category'
import { DroppedScreen } from '@/screens/dropped'
import { HomeScreen } from '@/screens/home'
import { QueueScreen } from '@/screens/queue'
import { GeneralSettingsScreen } from '@/screens/settings-general'
import { SettingsScreen } from '@/screens/settings'
import { StorageScreen } from '@/screens/storage'
import { ToolScreen } from '@/screens/tool'
import { WelcomeScreen } from '@/screens/welcome'

const rootRoute = createRootRoute({ component: AppShell })

const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: HomeScreen })

const droppedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dropped',
  component: DroppedScreen,
})

const browseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tools',
  component: BrowseScreen,
})

const queueRoute = createRoute({ getParentRoute: () => rootRoute, path: '/queue', component: QueueScreen })

const categoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tools/$categoryId',
  component: CategoryScreen,
})

const toolRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/tools/$categoryId/$toolId',
  component: ToolScreen,
})

const assistantsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/assistants',
  component: AssistantsScreen,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsScreen,
})

const settingsIndexRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/',
  component: GeneralSettingsScreen,
})

const storageRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/storage',
  component: StorageScreen,
})

const aboutRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/about',
  component: AboutScreen,
})

const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/welcome',
  component: WelcomeScreen,
})

export const routeTree = rootRoute.addChildren([
  homeRoute,
  droppedRoute,
  browseRoute,
  queueRoute,
  categoryRoute,
  toolRoute,
  assistantsRoute,
  settingsRoute.addChildren([settingsIndexRoute, storageRoute, aboutRoute]),
  welcomeRoute,
])
