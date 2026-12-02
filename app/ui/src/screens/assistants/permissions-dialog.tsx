import { Download, Folder, Puzzle, Shield } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import type { Assistant, AssistantPermissions } from '@/lib/api/api'
import { assistantNameKey } from '@/lib/assistant-labels'
import { cn } from '@/lib/cn'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'
import { AssistantBadge } from './assistant-badge'
import { accessMode, permissionKey } from './format'

type Mode = 'ask' | 'full'

const MODES: Mode[] = ['ask', 'full']

interface PermissionsDialogProps {
  assistant: Assistant
  kinds: string[]
  onClose(): void
}

export function PermissionsDialog({ assistant, kinds, onClose }: PermissionsDialogProps) {
  const { t } = useFluent()
  const savePermissions = useAssistantsStore((state) => state.savePermissions)
  const [permissions, setPermissions] = useState<AssistantPermissions>(assistant.permissions)
  const cards = useRef<HTMLDivElement>(null)
  const name = t(assistantNameKey(assistant.id))
  const mode = accessMode(permissions, kinds)
  const selectedMode: Mode | null = mode === 'full' ? 'full' : mode === 'ask' ? 'ask' : null
  const tabbableMode = selectedMode ?? 'ask'

  function setMode(next: Mode): void {
    setPermissions(
      Object.fromEntries(kinds.map((kind) => [kind, next === 'full' || kind === 'process-files'])),
    )
  }

  function onCardsKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const buttons = Array.from(cards.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    let next = -1
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (index + 1) % buttons.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + buttons.length) % buttons.length
    } else if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = buttons.length - 1
    }
    if (next < 0 || index < 0) {
      return
    }
    event.preventDefault()
    const nextMode = MODES[next]
    if (!nextMode) {
      return
    }
    setMode(nextMode)
    buttons[next]?.focus()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent className="max-w-[520px]">
        <div className="flex flex-col gap-[18px] p-5 pe-12">
          <div className="flex items-center gap-3">
            <AssistantBadge assistantId={assistant.id} />
            <div>
              <DialogTitle>{t('assistants-permissions-title', { name })}</DialogTitle>
              <DialogDescription className="text-sm">
                {t('assistants-permissions-description')}
              </DialogDescription>
            </div>
          </div>

          {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving focus: the selected card inside the group is the tab stop. */}
          <div
            ref={cards}
            role="radiogroup"
            aria-label={t('assistants-permissions-access')}
            className="grid grid-cols-2 gap-2.5"
            onKeyDown={onCardsKeyDown}
          >
            <ModeCard
              selected={selectedMode === 'ask'}
              tabIndex={tabbableMode === 'ask' ? 0 : -1}
              title={t('assistants-permissions-ask-title')}
              description={t('assistants-permissions-ask-description')}
              onSelect={() => setMode('ask')}
            />
            <ModeCard
              selected={selectedMode === 'full'}
              tabIndex={tabbableMode === 'full' ? 0 : -1}
              title={t('assistants-permissions-full-title')}
              description={t('assistants-permissions-full-description')}
              onSelect={() => setMode('full')}
            />
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {t('assistants-permissions-each')}
            </div>
            <div className="flex flex-col border-t border-border">
              {kinds.map((kind) => (
                <div key={kind} className="flex items-center gap-3 border-b border-border py-3">
                  <KindIcon kind={kind} />
                  <div className="min-w-0 flex-1">
                    <b className="block font-medium">{t(permissionKey(kind, 'title'))}</b>
                    <span className="text-xs text-muted-foreground">
                      {t(permissionKey(kind, 'description'))}
                    </span>
                  </div>
                  <Switch
                    checked={permissions[kind] ?? false}
                    onCheckedChange={(checked) => setPermissions({ ...permissions, [kind]: checked })}
                    aria-label={t(permissionKey(kind, 'title'))}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <Shield className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{t('assistants-permissions-note')}</span>
          </div>
        </div>

        <div className="flex justify-end border-t border-border bg-surface-sunken px-5 py-3.5">
          <Button
            onClick={() => {
              void savePermissions(assistant.id, permissions).then(onClose)
            }}
          >
            {t('assistants-permissions-done')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ModeCard({
  selected,
  tabIndex,
  title,
  description,
  onSelect,
}: {
  selected: boolean
  tabIndex: number
  title: string
  description: string
  onSelect(): void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={tabIndex}
      onClick={onSelect}
      className={cn(
        'flex flex-col gap-1 rounded-lg border border-border bg-surface p-3.5 text-start transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none',
        selected && 'border-primary shadow-[0_0_0_1px_var(--primary)]',
      )}
    >
      <b className="font-semibold">{title}</b>
      <span className="text-xs text-muted-foreground">{description}</span>
    </button>
  )
}

function KindIcon({ kind }: { kind: string }) {
  const Icon = kind === 'download' ? Download : kind === 'process-files' ? Folder : Puzzle
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
}
