import { Monitor, Moon, Sun } from 'lucide-react'
import { SelectMenu, type SelectMenuOption } from '@/components/ui/select-menu'
import type { Theme } from '@/lib/api/api'
import { useFluent } from '@/lib/i18n/context'
import { useSettingsStore } from '@/lib/stores/settings'

interface ThemeMenuProps {
  iconOnly?: boolean
  align?: 'start' | 'end'
  variant?: 'outline' | 'ghost'
}

export function ThemeMenu({ iconOnly = false, align = 'start', variant = 'outline' }: ThemeMenuProps) {
  const { t } = useFluent()
  const theme = useSettingsStore((state) => state.settings.theme)
  const setTheme = useSettingsStore((state) => state.setTheme)

  const options: SelectMenuOption<Theme>[] = [
    { value: 'system', label: t('theme-system'), icon: Monitor },
    { value: 'light', label: t('theme-light'), icon: Sun },
    { value: 'dark', label: t('theme-dark'), icon: Moon },
  ]
  const current = options.find((option) => option.value === theme) ?? options[0]

  return (
    <SelectMenu
      options={options}
      value={theme}
      onChange={setTheme}
      listLabel={t('theme-menu')}
      triggerLabel={t('theme-trigger', { theme: current.label })}
      triggerIcon={current.icon}
      iconOnly={iconOnly}
      align={align}
      variant={variant}
    />
  )
}
