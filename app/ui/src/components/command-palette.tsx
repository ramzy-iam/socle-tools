import { useNavigate } from '@tanstack/react-router'
import { Command } from 'cmdk'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Kbd } from '@/components/ui/kbd'
import { useNavigationStore } from '@/lib/stores/navigation'
import { useFluent } from '@/lib/i18n/context'
import { openReport } from '@/lib/report'
import { search, type ActionDefinition, type ActionId } from '@/lib/search'
import { shortcutModifier } from '@/lib/shortcuts'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const { t } = useFluent()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const { tools, actions } = useMemo(() => search(query, t), [query, t])

  function close(): void {
    setQuery('')
    onClose()
  }

  function openTool(categoryId: string, toolId: string): void {
    close()
    useNavigationStore.getState().openedFromPalette()
    void navigate({ to: '/tools/$categoryId/$toolId', params: { categoryId, toolId } })
  }

  function openAction(action: ActionDefinition): void {
    close()
    // Report opens the prefilled issue in the browser, not a page in the app.
    if (action.id === 'report') {
      void openReport()
      return
    }
    void navigate({ to: action.to })
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          close()
        }
      }}
      label={t('palette-title')}
      shouldFilter={false}
      loop
      overlayClassName="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[3px]"
      contentClassName="fixed inset-x-0 top-1/2 z-50 mx-auto w-[560px] max-w-[calc(100vw-32px)] -translate-y-1/2 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-[var(--shadow-xl)] focus:outline-none"
    >
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3.5 text-muted-foreground">
        <Search className="size-5 shrink-0" aria-hidden />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder={t('palette-search-label')}
          className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
        <Kbd>{t('palette-key-escape')}</Kbd>
      </div>

      <Command.List label={t('palette-title')} className="max-h-[340px] overflow-auto p-1.5">
        <Command.Empty className="px-2.5 py-3 text-sm text-muted-foreground">
          {t('palette-empty')}
        </Command.Empty>

        {tools.length > 0 ? (
          <Command.Group heading={t('palette-tools')} className={groupClass}>
            {tools.map((entry) => {
              const Icon = entry.tool.icon
              return (
                <Command.Item
                  key={entry.tool.id}
                  value={entry.tool.id}
                  onSelect={() => openTool(entry.category.id, entry.tool.id)}
                  className={`${itemClass} group`}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t(entry.tool.nameKey)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {t(entry.tool.descriptionKey)}
                    </span>
                  </span>
                  <span className="hidden shrink-0 group-data-[selected=true]:flex" aria-hidden>
                    <Kbd>{t('palette-key-enter')}</Kbd>
                  </span>
                </Command.Item>
              )
            })}
          </Command.Group>
        ) : null}

        {actions.length > 0 ? (
          <Command.Group heading={t('palette-go-to')} className={groupClass}>
            {actions.map((action) => {
              const Icon = action.icon
              return (
                <Command.Item
                  key={action.id}
                  value={`action-${action.id}`}
                  onSelect={() => openAction(action)}
                  className={itemClass}
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-semibold">{t(action.labelKey)}</span>
                  <ActionShortcut id={action.id} />
                </Command.Item>
              )
            })}
          </Command.Group>
        ) : null}
      </Command.List>

      <div className="flex gap-3.5 border-t border-border bg-surface-sunken px-4 py-2.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Kbd>{t('palette-key-up')}</Kbd>
          <Kbd>{t('palette-key-down')}</Kbd>
          {t('palette-hint-move')}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>{t('palette-key-enter')}</Kbd>
          {t('palette-hint-open')}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>{t('palette-key-escape')}</Kbd>
          {t('palette-hint-close')}
        </span>
      </div>
    </Command.Dialog>
  )
}

function ActionShortcut({ id }: { id: ActionId }) {
  const { t } = useFluent()
  if (id === 'queue') {
    return (
      <span className="flex shrink-0 items-center gap-0.5">
        <Kbd>{shortcutModifier()}</Kbd>
        <Kbd>{t('shortcut-key-queue')}</Kbd>
      </span>
    )
  }
  if (id === 'settings') {
    return (
      <span className="flex shrink-0 items-center gap-0.5">
        <Kbd>{shortcutModifier()}</Kbd>
        <Kbd>{t('shortcut-key-settings')}</Kbd>
      </span>
    )
  }
  return null
}

const groupClass =
  '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-1.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-items]]:flex [&_[cmdk-group-items]]:flex-col'

const itemClass = [
  'relative flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-start text-popover-foreground outline-none',
  'data-[selected=true]:bg-accent',
  "data-[selected=true]:before:absolute data-[selected=true]:before:start-[-6px] data-[selected=true]:before:top-2 data-[selected=true]:before:bottom-2 data-[selected=true]:before:w-[3px] data-[selected=true]:before:rounded-e-xs data-[selected=true]:before:bg-highlight-brand data-[selected=true]:before:content-['']",
].join(' ')
