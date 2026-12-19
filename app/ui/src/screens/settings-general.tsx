import { LanguageMenu } from '@/components/language-menu'
import { ThemeMenu } from '@/components/theme-menu'
import { errorMessageKey } from '@/lib/errors'
import { useFluent } from '@/lib/i18n/context'
import { useSettingsStore } from '@/lib/stores/settings'
import { OutputFolderSetting } from './settings-output-folder'

export function GeneralSettingsScreen() {
  const { t } = useFluent()
  const saveError = useSettingsStore((state) => state.saveError)

  return (
    <section className="rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex flex-wrap items-center gap-4 pb-4">
        <div className="min-w-0 flex-1">
          <b className="block font-semibold">{t('settings-language-title')}</b>
          <span className="text-sm text-muted-foreground">{t('settings-language-description')}</span>
        </div>
        <LanguageMenu align="end" />
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-border py-4">
        <div className="min-w-0 flex-1">
          <b className="block font-semibold">{t('settings-theme-title')}</b>
          <span className="text-sm text-muted-foreground">{t('settings-theme-description')}</span>
        </div>
        <ThemeMenu align="end" />
      </div>

      <OutputFolderSetting />

      {saveError ? (
        <p role="alert" className="border-t border-border pt-4 text-sm text-destructive-text">
          {t(errorMessageKey(saveError))}
        </p>
      ) : null}
    </section>
  )
}
