import { useEffect } from 'react'
import { SettingsNav } from '@/components/settings-nav'
import { BackButton } from '@/components/shell/back-button'
import { useFluent } from '@/lib/i18n/context'
import { useAssistantsStore } from '@/lib/stores/assistants'
import { ActivityPanel } from './activity-panel'
import { AllowedFoldersPanel } from './allowed-folders-panel'
import { AssistantList } from './assistant-list'
import { AssistantsGate } from './gate'

export function AssistantsScreen() {
  const { t } = useFluent()
  const load = useAssistantsStore((state) => state.load)
  const enabled = useAssistantsStore((state) => state.settings.enabled)

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="flex max-w-[980px] flex-col gap-[22px] px-9 pt-7 pb-10">
      <BackButton />
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold tracking-tight">{t('assistants-title')}</h1>
        <p className="max-w-[60ch] text-base text-muted-foreground">{t('assistants-description')}</p>
      </header>
      <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-7">
        <SettingsNav />
        <div className="flex min-w-0 flex-col gap-4">
          <AssistantsGate />
          {enabled ? (
            <>
              <AssistantList />
              <AllowedFoldersPanel />
              <ActivityPanel />
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
