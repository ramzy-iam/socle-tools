import { Globe } from 'lucide-react'
import { SelectMenu } from '@/components/ui/select-menu'
import { useFluent } from '@/lib/i18n/context'
import { LOCALE_CODES, LOCALES } from '@/lib/i18n/locales'
import { useSettingsStore } from '@/lib/stores/settings'

interface LanguageMenuProps {
  compact?: boolean
  align?: 'start' | 'end'
  variant?: 'outline' | 'ghost'
}

const LANGUAGE_OPTIONS = LOCALE_CODES.map((code) => ({ value: code, label: LOCALES[code].name }))

export function LanguageMenu({ compact = false, align = 'start', variant = 'outline' }: LanguageMenuProps) {
  const { t, locale } = useFluent()
  const setLanguage = useSettingsStore((state) => state.setLanguage)

  return (
    <SelectMenu
      options={LANGUAGE_OPTIONS}
      value={locale}
      onChange={setLanguage}
      listLabel={t('language-menu')}
      triggerLabel={t('language-trigger', { language: LOCALES[locale].name })}
      triggerIcon={compact ? Globe : undefined}
      align={align}
      variant={variant}
    />
  )
}
