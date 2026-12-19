import { Link, useRouterState } from '@tanstack/react-router'
import { ArrowDown, House, List, PanelLeftClose, PanelLeftOpen, Settings, type LucideIcon } from 'lucide-react'
import type { ReactElement } from 'react'
import lockup from '@/assets/brand/socle-tools-reversed.svg'
import symbol from '@/assets/brand/socle-symbol-reversed.svg'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CATEGORIES } from '@/lib/catalog'
import { cn } from '@/lib/cn'
import { useFluent } from '@/lib/i18n/context'
import { shortcutModifier } from '@/lib/shortcuts'
import { useAppUpdateStore } from '@/lib/stores/app-update'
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
      "before:absolute before:-start-3 before:top-[9px] before:bottom-[9px] before:w-[3px] before:rounded-e-xs before:bg-highlight-brand before:content-['']",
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
  const update = useAppUpdateStore((state) => state.update)
  const dismissedVersion = useAppUpdateStore((state) => state.dismissedVersion)
  const openUpdateDialog = useAppUpdateStore((state) => state.openDialog)
  const showUpdate = update !== null && update.version !== dismissedVersion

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
          // Collapsed, the symbol gives way to the expand button on hover or keyboard focus.
          collapsed ? 'group relative mb-4 justify-center px-0 pt-0.5' : 'justify-between px-1.5 pb-4 pt-0.5',
        )}
      >
        <img
          src={collapsed ? symbol : lockup}
          alt={t('app-name')}
          draggable={false}
          className={cn(
            'shrink-0',
            collapsed
              ? 'size-[22px] group-hover:invisible group-has-[button:focus-visible]:invisible'
              : 'block h-[18px] w-auto',
          )}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-controls="app-sidebar"
              aria-label={collapsed ? t('sidebar-expand') : t('sidebar-collapse')}
              className={cn(
                'text-sidebar-label hover:bg-sidebar-active hover:text-sidebar-foreground',
                collapsed &&
                  'absolute inset-0 m-auto size-8 opacity-0 group-hover:bg-sidebar-active group-hover:text-sidebar-foreground group-hover:opacity-100 focus-visible:bg-sidebar-active focus-visible:text-sidebar-foreground focus-visible:opacity-100',
              )}
            >
              <CollapseIcon className="size-4" aria-hidden />
            </Button>
          </TooltipTrigger>
          <TooltipContent side={collapsed ? 'right' : 'bottom'}>
            <span className="flex items-center gap-1.5">
              <span>{collapsed ? t('sidebar-expand') : t('sidebar-collapse')}</span>
              <Kbd>{shortcutModifier()}</Kbd>
              <Kbd>{t('shortcut-key-sidebar')}</Kbd>
            </span>
          </TooltipContent>
        </Tooltip>
      </div>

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
              : 'mx-2.5 mt-4 mb-1.5 text-xs font-semibold text-sidebar-label'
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

      <nav aria-label={t('nav-settings')} className="flex flex-col gap-0.5">
        {showUpdate ? (
          <NavTooltip label={t('update-available')} collapsed={collapsed}>
            <button
              type="button"
              onClick={openUpdateDialog}
              className={cn(
                'mb-1.5 flex h-9 w-full items-center gap-2 rounded-md text-start text-sm font-bold whitespace-nowrap text-sidebar-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
                collapsed
                  ? 'justify-center hover:bg-sidebar-active'
                  : 'bg-sidebar-border ps-1.5 pe-2 ring-1 ring-sidebar-border ring-inset hover:bg-sidebar-active',
              )}
            >
              <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-sidebar-foreground text-sidebar">
                <ArrowDown className="size-3.5" strokeWidth={2.6} aria-hidden />
              </span>
              <span className={cn('truncate', collapsed && 'sr-only')}>{t('update-action')}</span>
              <span
                className={cn(
                  'ms-auto text-xs font-semibold text-sidebar-muted tabular-nums',
                  collapsed && 'sr-only',
                )}
              >
                {update.version}
              </span>
            </button>
          </NavTooltip>
        ) : null}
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
