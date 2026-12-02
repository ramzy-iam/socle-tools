import { ChevronDown, Shield } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import type { AssistantActivityEntry } from '@/lib/api/api'
import { assistantShortNameKey } from '@/lib/assistant-labels'
import { cn } from '@/lib/cn'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { useAssistantsStore } from '@/lib/stores/assistants'

export function ActivityPanel() {
  const translator = useFluent()
  const { t } = translator
  const activity = useAssistantsStore((state) => state.activity)
  const clearActivity = useAssistantsStore((state) => state.clearActivity)
  const timeFormat = useMemo(
    () => new Intl.DateTimeFormat(translator.locale, { hour: '2-digit', minute: '2-digit' }),
    [translator.locale],
  )

  return (
    <details className="group rounded-2xl bg-surface shadow-[0_0_0_1px_var(--border)]">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-2xl px-5 py-4 font-semibold hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        {t('assistants-activity-title')}
        <span className="text-sm font-medium text-muted-foreground">
          {t('assistants-activity-summary', { count: activity.length })}
        </span>
        <span className="text-xs font-normal text-muted-foreground">
          {t('assistants-activity-local-short')}
        </span>
        <ChevronDown
          className="ms-auto size-4 text-muted-foreground transition-transform duration-200 ease-out group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="flex flex-col gap-2 px-5 pb-5 pt-1">
        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
          <Shield className="size-4 shrink-0" aria-hidden />
          <span>{t('assistants-activity-local')}</span>
          <span className="flex-1" />
          <Button
            variant="ghost"
            size="sm"
            disabled={activity.length === 0}
            onClick={() => {
              void clearActivity()
            }}
          >
            {t('assistants-activity-clear')}
          </Button>
        </div>

        {activity.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t('assistants-activity-empty')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  {(
                    [
                      'assistants-activity-time',
                      'assistants-activity-assistant',
                      'assistants-activity-action',
                      'assistants-activity-result',
                    ] as const
                  ).map((key) => (
                    <th
                      key={key}
                      scope="col"
                      className="pb-2 pe-2 text-start text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground"
                    >
                      {t(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activity.map((entry) => (
                  <tr key={entry.id} className="border-t border-border">
                    <td className="whitespace-nowrap py-2.5 pe-2 align-top font-mono text-xs">
                      {timeFormat.format(new Date(entry.at))}
                    </td>
                    <td className="py-2.5 pe-2 align-top">
                      {t(assistantShortNameKey(entry.assistantId))}
                    </td>
                    <td className="py-2.5 pe-2 align-top">{actionLabel(entry, translator)}</td>
                    <td
                      className={cn(
                        'py-2.5 align-top',
                        entry.result === 'done' && 'text-success-text',
                        entry.result === 'refused' && 'text-destructive-text',
                      )}
                    >
                      {resultLabel(entry, translator)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </details>
  )
}

function actionLabel(entry: AssistantActivityEntry, translator: Translator): string {
  const tool = translator.t(`tool-${entry.toolId}-name`)
  if (entry.paths.length === 0) {
    return tool
  }
  if (entry.paths.length === 1) {
    return `${tool} · ${fileName(entry.paths[0])}`
  }
  return `${tool} · ${translator.t('assistants-activity-files', { count: entry.paths.length })}`
}

function resultLabel(entry: AssistantActivityEntry, translator: Translator): string {
  if (entry.result === 'done') {
    if (entry.sizeBytes === null) {
      return translator.t('assistants-activity-done')
    }
    const size = formatBytes(entry.sizeBytes, translator)
    return `${translator.t('assistants-activity-done')} · ${size}`
  }
  if (entry.result === 'allowed') {
    return translator.t('assistants-activity-allowed')
  }
  return entry.reason === 'folder-not-allowed'
    ? translator.t('assistants-activity-refused-folder')
    : translator.t('assistants-activity-refused-declined')
}

function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] ?? path
}
