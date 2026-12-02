import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { api, type Assistant, type ConnectionPreview } from '@/lib/api/api'
import { assistantNameKey } from '@/lib/assistant-labels'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'

interface ConnectDialogProps {
  assistant: Assistant
  onClose(): void
}

export function ConnectDialog({ assistant, onClose }: ConnectDialogProps) {
  const { t } = useFluent()
  const connect = useAssistantsStore((state) => state.connect)
  const [preview, setPreview] = useState<ConnectionPreview | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const name = t(assistantNameKey(assistant.id))

  useEffect(() => {
    let active = true
    api.preview_assistant_connection(assistant.id).then(
      (next) => {
        if (active) {
          setPreview(next)
        }
      },
      () => {
        if (active) {
          setFailed(true)
        }
      },
    )
    return () => {
      active = false
    }
  }, [assistant.id])

  async function confirm(): Promise<void> {
    setBusy(true)
    setFailed(false)
    try {
      await connect(assistant.id)
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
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
      <DialogContent>
        <div className="flex flex-col gap-4 p-5 pe-12">
          <div>
            <DialogTitle>{t('assistants-connect-title', { name })}</DialogTitle>
            <DialogDescription className="mt-1 text-sm">
              {t('assistants-connect-description')}
            </DialogDescription>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {t('assistants-connect-file')}
            </span>
            <code className="block overflow-hidden text-ellipsis whitespace-nowrap rounded-md border border-border bg-surface-sunken px-3 py-2 font-mono text-xs">
              {preview?.configPath ?? '\u2026'}
            </code>
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
              {t('assistants-connect-entry')}
            </span>
            <pre className="overflow-x-auto rounded-md border border-border bg-surface-sunken px-3 py-2 font-mono text-xs">
              {preview?.entry ?? '\u2026'}
            </pre>
          </div>
          {failed ? (
            <p role="alert" className="text-sm text-destructive-text">
              {t('assistants-connect-error')}
            </p>
          ) : null}
        </div>
        <div className="flex justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
          <Button variant="outline" onClick={onClose}>
            {t('assistants-cancel')}
          </Button>
          <Button
            disabled={preview === null || busy}
            onClick={() => {
              void confirm()
            }}
          >
            {t('assistants-connect-confirm', { name })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
