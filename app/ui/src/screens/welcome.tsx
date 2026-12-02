import { useNavigate } from '@tanstack/react-router'
import { Check, RotateCcw, ShieldCheck, WifiOff, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import motionDark from '@/assets/brand/animated-on-dark.svg'
import motionLight from '@/assets/brand/animated-on-light.svg'
import symbolColour from '@/assets/brand/socle-symbol-colour.svg'
import symbolReversed from '@/assets/brand/socle-symbol-reversed.svg'
import lockupColour from '@/assets/brand/socle-tools-colour.svg'
import lockupReversed from '@/assets/brand/socle-tools-reversed.svg'
import { LanguageMenu } from '@/components/language-menu'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { errorMessageKey } from '@/lib/errors'
import { useFluent } from '@/lib/i18n/context'
import { usePrefersReducedMotion } from '@/lib/motion'
import { useSettingsStore } from '@/lib/stores/settings'
import { useResolvedTheme } from '@/lib/theme'

export function WelcomeScreen() {
  const { t } = useFluent()
  const navigate = useNavigate()
  const update = useSettingsStore((state) => state.update)
  const saveError = useSettingsStore((state) => state.saveError)
  const resolvedTheme = useResolvedTheme()
  const reducedMotion = usePrefersReducedMotion()
  const [replay, setReplay] = useState(0)

  const dark = resolvedTheme === 'dark'
  const lockup = dark ? lockupReversed : lockupColour
  const animation = dark ? motionDark : motionLight
  const symbol = dark ? symbolReversed : symbolColour

  function getStarted(): void {
    update({ welcomeSeen: true })
    void navigate({ to: '/', replace: true })
  }

  return (
    <div className="fixed inset-x-0 top-[38px] bottom-0 z-20 grid grid-cols-1 grid-rows-[260px_minmax(0,1fr)] gap-0 overflow-y-auto bg-background p-4 min-[900px]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] min-[900px]:grid-rows-1 min-[900px]:overflow-hidden">
      <div className="welcome-stage relative isolate flex items-center justify-center overflow-hidden rounded-[20px]">
        {reducedMotion ? (
          <img
            src={symbol}
            alt={t('welcome-animation-alt')}
            className="w-[min(58%,300px)] drop-shadow-[0_24px_40px_color-mix(in_srgb,var(--pine-950)_18%,transparent)]"
          />
        ) : (
          <img
            key={replay}
            src={animation}
            alt={t('welcome-animation-alt')}
            className="w-[min(78%,420px)] drop-shadow-[0_24px_40px_color-mix(in_srgb,var(--pine-950)_18%,transparent)]"
          />
        )}
        {reducedMotion ? null : (
          <button
            type="button"
            onClick={() => {
              setReplay((value) => value + 1)
            }}
            className="absolute start-4 bottom-4 inline-flex h-[30px] items-center gap-1.5 rounded-full bg-pine-50/70 px-3 text-xs font-semibold text-pine-800 backdrop-blur-[6px] hover:bg-pine-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:bg-pine-100/10 dark:text-pine-50 dark:hover:bg-pine-100/20"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {t('welcome-replay')}
          </button>
        )}
      </div>

      <div className="relative flex min-w-0 flex-col justify-center gap-[22px] px-[clamp(28px,5vw,64px)] py-8">
        <div className="absolute end-2 top-2 flex flex-col items-end gap-1">
          <div className="flex items-center gap-1">
            <LanguageMenu compact align="end" variant="ghost" />
            <ThemeToggle />
          </div>
          {saveError ? (
            <p role="alert" className="max-w-[260px] text-end text-xs text-destructive-text">
              {t(errorMessageKey(saveError))}
            </p>
          ) : null}
        </div>

        <img src={lockup} alt={t('app-name')} className="h-[30px] w-auto self-start" />

        <h1 className="max-w-[22ch] text-[clamp(30px,3.4vw,42px)] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance">
          {t('welcome-headline')}
        </h1>
        <p className="max-w-[42ch] text-base text-muted-foreground">{t('welcome-intro')}</p>

        <ul className="flex flex-col gap-3">
          <PromiseItem icon={ShieldCheck} text={t('welcome-promise-private')} />
          <PromiseItem icon={Check} text={t('welcome-promise-originals')} />
          <PromiseItem icon={WifiOff} text={t('welcome-promise-offline')} />
        </ul>

        <div className="flex flex-wrap items-center gap-3.5 pt-1.5">
          <Button size="lg" className="min-w-[180px]" onClick={getStarted}>
            {t('welcome-get-started')}
          </Button>
          <span className="text-sm text-muted-foreground">{t('welcome-drop-hint')}</span>
        </div>
      </div>
    </div>
  )
}

function PromiseItem({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <li className="flex items-center gap-3 font-medium">
      <span className="flex size-[30px] flex-none items-center justify-center rounded-[9px] bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      {text}
    </li>
  )
}
