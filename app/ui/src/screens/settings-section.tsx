import type { ReactNode } from 'react'
import { useFluent } from '@/lib/i18n/context'

interface SettingsSectionProps {
  titleKey: string
  descriptionKey: string
  children?: ReactNode
}

export function SettingsSection({ titleKey, descriptionKey, children }: SettingsSectionProps) {
  const { t } = useFluent()

  return (
    <section className="rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
      <h2 className="text-base font-semibold">{t(titleKey)}</h2>
      <p className="mt-1 max-w-[60ch] text-base text-muted-foreground">{t(descriptionKey)}</p>
      {children}
    </section>
  )
}
