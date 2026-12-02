import { Outlet } from '@tanstack/react-router'
import { BackButton } from '@/components/shell/back-button'
import { SettingsNav } from '@/components/settings-nav'
import { useFluent } from '@/lib/i18n/context'

export function SettingsScreen() {
  const { t } = useFluent()

  return (
    <div className="flex max-w-[980px] flex-col gap-[22px] px-9 pt-7 pb-10">
      <BackButton />
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold tracking-tight">{t('settings-title')}</h1>
        <p className="max-w-[60ch] text-base text-muted-foreground">{t('settings-description')}</p>
      </header>
      <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-7">
        <SettingsNav />
        <Outlet />
      </div>
    </div>
  )
}
