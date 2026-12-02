import { Bot } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { ConfirmationRequest } from '@/lib/api/api'
import { assistantShortNameKey } from '@/lib/assistant-labels'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'

// Shown wherever the user is: an assistant waits for an answer (MCP-06, MCP-09).
export function AssistantRequestDialog() {
  const pending = useAssistantsStore((state) => state.pending)
  const answer = useAssistantsStore((state) => state.answer)
  const request = pending[0]

  if (!request) {
    return null
  }

  return <RequestDialog key={request.id} request={request} answer={answer} />
}

function RequestDialog({
  request,
  answer,
}: {
  request: ConfirmationRequest
  answer(requestId: string, allow: boolean, alwaysAllow: boolean): Promise<void>
}) {
  const { t } = useFluent()
  const [alwaysAllow, setAlwaysAllow] = useState(false)
  const name = t(assistantShortNameKey(request.assistantId))

  function refuse(): void {
    void answer(request.id, false, false)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          refuse()
        }
      }}
    >
      <DialogContent>
        <div className="p-5 pe-12">
          <DialogTitle className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground"
            >
              <Bot className="size-5" />
            </span>
            {request.kind === 'download'
              ? t('assistants-request-download-title', { name })
              : t('assistants-request-generic-title', { name })}
          </DialogTitle>
          <DialogDescription className="mt-2.5 text-sm">
            {request.kind === 'download'
              ? t('assistants-request-download-description', { name, folder: request.folder })
              : t('assistants-request-generic-description', { name })}
          </DialogDescription>
          <div className="mt-3.5 overflow-hidden text-ellipsis whitespace-nowrap rounded-md border border-border bg-surface-sunken px-3 py-2.5 font-mono text-xs">
            {request.url}
          </div>
          <label className="mt-4 flex items-center gap-2.5 font-medium">
            <input
              type="checkbox"
              checked={alwaysAllow}
              onChange={(event) => setAlwaysAllow(event.target.checked)}
              className="size-4 accent-[var(--primary)]"
            />
            {t('assistants-request-always', { name })}
          </label>
          <p className="mt-1.5 ms-6 text-xs text-muted-foreground">{t('assistants-request-hint')}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
          <Button variant="outline" onClick={refuse}>
            {t('assistants-request-refuse')}
          </Button>
          <Button
            onClick={() => {
              void answer(request.id, true, alwaysAllow)
            }}
          >
            {t('assistants-request-allow')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
