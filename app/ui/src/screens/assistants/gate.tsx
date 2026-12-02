import { Switch } from '@/components/ui/switch'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'

export function AssistantsGate() {
  const { t } = useFluent()
  const enabled = useAssistantsStore((state) => state.settings.enabled)
  const setEnabled = useAssistantsStore((state) => state.setEnabled)

  return (
    <section className="rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{t('assistants-allow-title')}</h2>
          <p className="mt-1 max-w-[70ch] text-base text-muted-foreground">
            {t(enabled ? 'assistants-allow-description' : 'assistants-off-description')}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(next) => {
            void setEnabled(next)
          }}
          aria-label={t('assistants-allow-title')}
        />
      </div>
    </section>
  )
}
