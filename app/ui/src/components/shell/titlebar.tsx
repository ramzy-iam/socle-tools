import { useFluent } from '@/lib/i18n/context'

export function Titlebar() {
  const { t } = useFluent()

  return (
    <div className="flex h-[38px] flex-none items-center justify-center border-b border-border bg-surface text-sm font-semibold text-muted-foreground">
      {t('app-name')}
    </div>
  )
}
