import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'
import { AssistantRow } from './assistant-row'

export function AssistantList() {
  const { t } = useFluent()
  const assistants = useAssistantsStore((state) => state.assistants)

  return (
    <section className="rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
      <h2 className="text-base font-semibold">{t('assistants-list-title')}</h2>
      <div className="mt-3 flex flex-col gap-2.5">
        {assistants.map((assistant) => (
          <AssistantRow key={assistant.id} assistant={assistant} />
        ))}
      </div>
    </section>
  )
}
