import { Navigate, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AssistantRequestDialog } from '@/components/assistants/request-dialog'
import { CommandPalette } from '@/components/command-palette'
import { DroppedNotice } from '@/components/dropped-notice'
import { JobAnnouncer } from '@/components/job-announcer'
import { TooltipProvider } from '@/components/ui/tooltip'
import { api } from '@/lib/api/api'
import { connectAssistantEvents, connectJobEvents, loadJobs } from '@/lib/api/bridge'
import { findTool } from '@/lib/catalog'
import { classifyDroppedFiles } from '@/lib/dropped-files'
import { useFluent } from '@/lib/i18n/context'
import { screenLabelKey } from '@/lib/screen-label'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'
import { useNavigationStore } from '@/lib/stores/navigation'
import { useSettingsStore } from '@/lib/stores/settings'
import { useSplashStore } from '@/lib/stores/splash'
import { useApplyTheme } from '@/lib/theme'
import { Splash } from '@/screens/splash'
import { Sidebar } from './sidebar'
import { useGoBack } from './use-go-back'

export function AppShell() {
  useApplyTheme()

  const navigate = useNavigate()
  const href = useRouterState({ select: (state) => state.location.href })
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { t } = useFluent()
  const visit = useNavigationStore((state) => state.visit)
  const collapsed = useSettingsStore((state) => state.settings.sidebarCollapsed)
  const toggleSidebar = useSettingsStore((state) => state.toggleSidebar)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const focusBeforePalette = useRef<HTMLElement | null>(null)
  const pathnameRef = useRef(pathname)
  const activeToolId = toolIdFromPath(pathname)
  const { goBack } = useGoBack()
  const hydrated = useSettingsStore((state) => state.hydrated)
  const welcomeSeen = useSettingsStore((state) => state.settings.welcomeSeen)
  const splashPhase = useSplashStore((state) => state.phase)
  const finishSplash = useSplashStore((state) => state.finish)

  useEffect(() => {
    if (hydrated) {
      useSplashStore.getState().begin(welcomeSeen)
    }
  }, [hydrated, welcomeSeen])

  useEffect(() => {
    pathnameRef.current = pathname
  }, [pathname])

  // Before paint, so a tool screen never shows the Back of the page before it.
  useLayoutEffect(() => {
    visit({ href, labelKey: screenLabelKey(pathname) })
  }, [href, pathname, visit])

  useEffect(() => {
    const onToolScreen = activeToolId !== null && findTool(activeToolId) !== undefined
    // Taken over even where there is no Back, so the web view does not walk its own history.
    const goBackFromShortcut = (event: Event) => {
      event.preventDefault()
      if (onToolScreen && !document.querySelector('[role="dialog"]')) {
        goBack()
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.altKey && event.key === 'ArrowLeft') || (event.metaKey && event.key === '[')) {
        goBackFromShortcut(event)
      }
    }
    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 3) {
        goBackFromShortcut(event)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [activeToolId, goBack])

  useEffect(() => {
    const disconnectJobs = connectJobEvents()
    const disconnectAssistants = connectAssistantEvents()
    void loadJobs()
    return () => {
      disconnectJobs()
      disconnectAssistants()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'b') {
        event.preventDefault()
        toggleSidebar()
        return
      }
      if (key === 'k') {
        event.preventDefault()
        if (!paletteOpen) {
          focusBeforePalette.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null
        }
        setPaletteOpen(!paletteOpen)
        return
      }
      if (key === 'j') {
        event.preventDefault()
        void navigate({ to: '/queue' })
        return
      }
      if (key === ',') {
        event.preventDefault()
        void navigate({ to: '/settings' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [toggleSidebar, navigate, paletteOpen])

  useEffect(() => {
    if (paletteOpen) {
      return
    }
    const target = focusBeforePalette.current
    focusBeforePalette.current = null
    if (target?.isConnected) {
      target.focus()
    }
  }, [paletteOpen])

  useEffect(() => {
    async function handleDrop(paths: string[]): Promise<void> {
      const currentPath = pathnameRef.current
      const targetToolId = toolIdFromPath(currentPath)
      const onToolScreen = targetToolId !== null && findTool(targetToolId) !== undefined
      const store = useDroppedFilesStore.getState()
      await classifyDroppedFiles(paths)
      if (onToolScreen && targetToolId) {
        store.assignToTool(targetToolId)
        return
      }
      if (currentPath === '/welcome') {
        useSettingsStore.getState().update({ welcomeSeen: true })
      }
      void navigate({ to: '/dropped' })
    }

    return api.subscribe('file-drag', (event) => {
      if (event.type === 'enter') {
        useDroppedFilesStore.getState().setDragging(true)
        return
      }
      if (event.type === 'leave') {
        useDroppedFilesStore.getState().setDragging(false)
        return
      }
      useDroppedFilesStore.getState().setDragging(false)
      if (event.paths.length === 0) {
        return
      }
      void handleDrop(event.paths)
    })
  }, [navigate])

  if (!hydrated || splashPhase === 'pending') {
    return <div className="h-screen bg-background" />
  }

  if (splashPhase === 'playing') {
    return <Splash onDone={finishSplash} />
  }

  if (!welcomeSeen && pathname !== '/welcome') {
    return <Navigate to="/welcome" replace />
  }

  function focusMain(): void {
    const main = document.getElementById('main-content')
    main?.focus()
  }

  return (
    <TooltipProvider delayDuration={0} skipDelayDuration={0}>
      <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
        <a
          href="#main-content"
          onClick={(event) => {
            event.preventDefault()
            focusMain()
          }}
          className="fixed start-2 -top-20 z-[var(--z-toast)] rounded-md bg-surface px-4 py-2 font-semibold text-foreground shadow-lg focus:top-2 focus:ring-2 focus:ring-ring focus:outline-none"
        >
          {t('skip-to-content')}
        </a>
        <div className="shell-body min-h-0 flex-1" data-collapsed={collapsed}>
          <Sidebar inert={pathname === '/welcome'} />
          <main
            id="main-content"
            aria-label={t('main-label')}
            tabIndex={-1}
            className="min-w-0 overflow-auto focus:outline-none"
          >
            <Outlet />
          </main>
        </div>
        <AssistantRequestDialog />
        <JobAnnouncer />
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <DroppedNotice toolId={activeToolId} />
    </TooltipProvider>
  )
}

function toolIdFromPath(pathname: string): string | null {
  const match = /^\/tools\/[^/]+\/([^/]+)\/?$/.exec(pathname)
  return match?.[1] ?? null
}
