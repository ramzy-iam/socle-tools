import { Link, useRouterState } from '@tanstack/react-router'
import { Bot, House, List, PanelLeftClose, PanelLeftOpen, Settings, type LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import lockup from '@/assets/brand/socle-tools-reversed.svg'
import symbol from '@/assets/brand/socle-symbol-reversed.svg'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CATEGORIES } from '@/lib/catalog'
import { cn } from '@/lib/cn'
import { useFluent } from '@/lib/i18n/context'
import { activeJobCount, useJobsStore } from '@/lib/stores/jobs'
import { useSettingsStore } from '@/lib/stores/settings'

function isActive(pathname: string, path: string, exact = false): boolean {
  if (exact) {
    return pathname === path
  }
  return pathname === path || pathname.startsWith(`${path}/`)
}

function navClass(active: boolean, collapsed: boolean): string {
  return cn(
    'relative flex h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 text-start font-medium whitespace-nowrap text-sidebar-muted transition-colors duration-150 hover:bg-sidebar-active hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
    collapsed && 'justify-center px-0',
    active && 'bg-sidebar-active text-sidebar-foreground',
    active &&
      "before:absolute before:-start-3 before:top-[9px] before:bottom-[9px] before:w-[3px] before:rounded-e-[3px] before:bg-highlight-brand before:content-['']",
  )
}

function NavTooltip({
  label,
  collapsed,
  children,
}: {
  label: string
  collapsed: boolean
  children: ReactElement
}) {
  if (!collapsed) {
    return children
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

function NavContent({
  icon: Icon,
  label,
  count,
  countLabel,
  collapsed,
}: {
  icon: LucideIcon
  label: string
  count?: number
  countLabel?: string
  collapsed: boolean
}) {
  return (
    <>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
      {count ? (
        <>
          <span
            aria-hidden
            className={cn(
              'ms-auto rounded-full bg-sidebar-active px-1.5 text-xs font-bold text-sidebar-foreground',
              collapsed && 'sr-only',
            )}
          >
            {count}
          </span>
          <span className="sr-only">{countLabel}</span>
        </>
      ) : null}
    </>
  )
}

export function Sidebar({ inert = false }: { inert?: boolean }) {
  const { t } = useFluent()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const collapsed = useSettingsStore((state) => state.settings.sidebarCollapsed)
  const toggleSidebar = useSettingsStore((state) => state.toggleSidebar)
  const jobs = useJobsStore((state) => state.jobs)
  const running = activeJobCount(jobs)
  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <aside
      id="app-sidebar"
      aria-label={t('sidebar-label')}
      inert={inert}
      className="flex min-w-0 flex-col overflow-hidden bg-sidebar px-3 py-3.5 text-sidebar-foreground"
    >
      <div
        className={cn(
          'flex min-h-[34px] items-center gap-2',
          collapsed ? 'flex-col px-0 pt-0.5' : 'justify-between px-1.5 pb-4 pt-0.5',
        )}
      >
        <Link
          to="/"
          aria-label={t('app-name')}
          className="shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
        >
          <img
            src={collapsed ? symbol : lockup}
            alt=""
            aria-hidden
            className={collapsed ? 'size-[22px]' : 'block h-[18px] w-auto'}
          />
        </Link>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              aria-label={collapsed ? t('sidebar-expand') : t('sidebar-collapse')}
              className="text-sidebar-label hover:bg-sidebar-active hover:text-sidebar-foreground"
            >
              <CollapseIcon className="size-4" aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent side={collapsed ? 'right' : 'bottom'}>
            {collapsed ? t('sidebar-expand-hint') : t('sidebar-collapse-hint')}
          </TooltipContent>
        </Tooltip>
      </div>

      {collapsed ? <div className="mt-2.5 mb-3 h-px w-7 self-center bg-sidebar-border" /> : null}

      <nav aria-label={t('nav-main')} className="flex flex-col gap-0.5">
        <NavTooltip label={t('nav-home')} collapsed={collapsed}>
          <Link
            to="/"
            aria-current={isActive(pathname, '/', true) ? 'page' : undefined}
            className={navClass(isActive(pathname, '/', true), collapsed)}
          >
            <NavContent icon={House} label={t('nav-home')} collapsed={collapsed} />
          </Link>
        </NavTooltip>
        <NavTooltip label={t('nav-queue')} collapsed={collapsed}>
          <Link
            to="/queue"
            aria-current={isActive(pathname, '/queue') ? 'page' : undefined}
            className={navClass(isActive(pathname, '/queue'), collapsed)}
          >
            <NavContent
              icon={List}
              label={t('nav-queue')}
              count={running}
              countLabel={t('nav-queue-running', { count: running })}
              collapsed={collapsed}
            />
          </Link>
        </NavTooltip>

        <div
          className={
            collapsed
              ? 'mx-1.5 my-3 h-px bg-sidebar-border'
              : 'mx-2.5 mt-4 mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-sidebar-label'
          }
        >
          {collapsed ? null : t('nav-tools')}
        </div>

        {CATEGORIES.map((category) => {
          const label = t(category.nameKey)
          return (
            <NavTooltip key={category.id} label={label} collapsed={collapsed}>
              <Link
                to="/tools/$categoryId"
                params={{ categoryId: category.id }}
                aria-current={isActive(pathname, `/tools/${category.id}`) ? 'page' : undefined}
                className={navClass(isActive(pathname, `/tools/${category.id}`), collapsed)}
              >
                <NavContent icon={category.icon} label={label} collapsed={collapsed} />
              </Link>
            </NavTooltip>
          )
        })}
      </nav>

      <div className="flex-1" />

      <nav aria-label={t('nav-more')} className="flex flex-col gap-0.5">
        <NavTooltip label={t('nav-assistants')} collapsed={collapsed}>
          <Link
            to="/assistants"
            aria-current={isActive(pathname, '/assistants') ? 'page' : undefined}
            className={navClass(isActive(pathname, '/assistants'), collapsed)}
          >
            <NavContent icon={Bot} label={t('nav-assistants')} collapsed={collapsed} />
          </Link>
        </NavTooltip>
        <NavTooltip label={t('nav-settings')} collapsed={collapsed}>
          <Link
            to="/settings"
            aria-current={isActive(pathname, '/settings') ? 'page' : undefined}
            className={navClass(isActive(pathname, '/settings'), collapsed)}
          >
            <NavContent icon={Settings} label={t('nav-settings')} collapsed={collapsed} />
          </Link>
        </NavTooltip>
      </nav>
    </aside>
  )
}
