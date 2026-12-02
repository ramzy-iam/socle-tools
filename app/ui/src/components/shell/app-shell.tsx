import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { AssistantRequestDialog } from '@/components/assistants/request-dialog'
import { CommandPalette } from '@/components/command-palette'
import { DroppedNotice } from '@/components/dropped-notice'
import { JobAnnouncer } from '@/components/job-announcer'
import { TooltipProvider } from '@/components/ui/tooltip'
import { api, type ClassifiedFile } from '@/lib/api/api'
import { connectAssistantEvents, connectJobEvents, loadJobs } from '@/lib/api/bridge'
import { findTool } from '@/lib/catalog'
import { hasFiles, pathsFromTransfer } from '@/lib/file-drop'
import { useFluent } from '@/lib/i18n/context'
import { screenLabelKey } from '@/lib/screen-label'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'
import { useNavigationStore } from '@/lib/stores/navigation'
import { useSettingsStore } from '@/lib/stores/settings'
import { useApplyTheme } from '@/lib/theme'
import { Sidebar } from './sidebar'
import { Titlebar } from './titlebar'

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
  const activeToolId = toolIdFromPath(pathname)
  const hydrated = useSettingsStore((state) => state.hydrated)
  const welcomeSeen = useSettingsStore((state) => state.settings.welcomeSeen)

  useEffect(() => {
    visit({ href, labelKey: screenLabelKey(pathname) })
  }, [href, pathname, visit])

  useEffect(() => {
    if (!hydrated || welcomeSeen || pathname === '/welcome') {
      return
    }
    void navigate({ to: '/welcome', replace: true })
  }, [hydrated, welcomeSeen, pathname, navigate])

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
    const onDragOver = (event: DragEvent) => {
      if (hasFiles(event)) {
        event.preventDefault()
      }
    }

    const onDrop = async (event: DragEvent) => {
      const paths = pathsFromTransfer(event.dataTransfer)
      if (paths.length === 0) {
        return
      }
      event.preventDefault()
      const targetToolId = toolIdFromPath(pathname)
      let files: ClassifiedFile[]
      try {
        files = await api.classify_files(paths)
      } catch {
        return
      }
      const store = useDroppedFilesStore.getState()
      store.setFiles(files)
      if (targetToolId && findTool(targetToolId)) {
        store.assignToTool(targetToolId)
        return
      }
      void navigate({ to: '/dropped' })
    }

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [pathname, navigate])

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
        <Titlebar />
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
