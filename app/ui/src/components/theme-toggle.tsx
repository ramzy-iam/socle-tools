import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useFluent } from '@/lib/i18n/context'
import { useSettingsStore } from '@/lib/stores/settings'
import { useResolvedTheme } from '@/lib/theme'

export function ThemeToggle() {
  const { t } = useFluent()
  const setTheme = useSettingsStore((state) => state.setTheme)
  const dark = useResolvedTheme() === 'dark'
  const label = t(dark ? 'theme-switch-to-light' : 'theme-switch-to-dark')

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          onClick={() => {
            setTheme(dark ? 'light' : 'dark')
          }}
          className="size-[34px] rounded-md border border-input bg-card text-muted-foreground hover:border-border-strong hover:bg-muted hover:text-foreground"
        >
          {dark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}
