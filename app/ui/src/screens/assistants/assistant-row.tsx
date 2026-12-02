import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Assistant } from '@/lib/api/api'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'
import { AssistantBadge } from './assistant-badge'
import { AssistantMenu } from './assistant-menu'
import { ConnectDialog } from './connect-dialog'
import { assistantNameKey } from '@/lib/assistant-labels'
import { accessSummaryKey } from './format'

export function AssistantRow({ assistant }: { assistant: Assistant }) {
  const { t } = useFluent()
  const kinds = useAssistantsStore((state) => state.kinds)
  const [connecting, setConnecting] = useState(false)
  const name = t(assistantNameKey(assistant.id))
  const connected = assistant.state === 'connected'
  const installed = assistant.state !== 'not-installed'

  return (
    <div className="rounded-lg bg-surface shadow-[0_0_0_1px_var(--border)]">
      <div className="flex items-center gap-3 px-4 py-3.5">
        <AssistantBadge assistantId={assistant.id} />
        <div className="min-w-0 flex-1">
          <b className="block font-semibold">{name}</b>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {connected ? (
              <>
                <span aria-hidden className="size-1.5 rounded-full bg-success" />
                <span className="text-success-text">{t('assistants-status-connected')}</span>
                <span aria-hidden>·</span>
                <span>{t(accessSummaryKey(assistant.permissions, kinds))}</span>
              </>
            ) : installed ? (
              <span>{t('assistants-status-available')}</span>
            ) : (
              <span>{t('assistants-status-not-installed')}</span>
            )}
          </span>
        </div>

        {connected ? (
          <AssistantMenu assistant={assistant} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={!installed}
            aria-label={t('assistants-connect-for', { name })}
            onClick={() => setConnecting(true)}
          >
            {t('assistants-connect')}
          </Button>
        )}
      </div>

      {connecting ? <ConnectDialog assistant={assistant} onClose={() => setConnecting(false)} /> : null}
    </div>
  )
}
