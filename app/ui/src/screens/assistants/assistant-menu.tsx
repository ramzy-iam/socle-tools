import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { MoreHorizontal, Shield, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Assistant } from '@/lib/api/api'
import { assistantNameKey } from '@/lib/assistant-labels'
import { cn } from '@/lib/cn'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'
import { PermissionsDialog } from './permissions-dialog'

const itemClass =
  'flex cursor-default select-none items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm font-medium outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground'

export function AssistantMenu({ assistant }: { assistant: Assistant }) {
  const { t } = useFluent()
  const kinds = useAssistantsStore((state) => state.kinds)
  const disconnect = useAssistantsStore((state) => state.disconnect)
  const [permissionsOpen, setPermissionsOpen] = useState(false)
  const openingDialog = useRef(false)
  const name = t(assistantNameKey(assistant.id))

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            aria-label={t('assistants-menu-label', { name })}
            className="flex size-8 items-center justify-center rounded-sm text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            collisionPadding={8}
            onCloseAutoFocus={(event) => {
              if (openingDialog.current) {
                openingDialog.current = false
                event.preventDefault()
              }
            }}
            className="z-[var(--z-dropdown)] min-w-[190px] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          >
            <DropdownMenu.Item
              className={itemClass}
              onSelect={() => {
                openingDialog.current = true
                setPermissionsOpen(true)
              }}
            >
              <Shield className="size-4 text-muted-foreground" aria-hidden />
              {t('assistants-menu-permissions')}
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item
              className={cn(itemClass, 'text-destructive-text data-[highlighted]:text-destructive-text')}
              onSelect={() => {
                void disconnect(assistant.id)
              }}
            >
              <X className="size-4" aria-hidden />
              {t('assistants-menu-disconnect')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      {permissionsOpen ? (
        <PermissionsDialog
          assistant={assistant}
          kinds={kinds}
          onClose={() => setPermissionsOpen(false)}
        />
      ) : null}
    </>
  )
}
