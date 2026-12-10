import { useEffect, useState } from 'react'
import motionDark from '@/assets/brand/animated-tools-on-dark.svg'
import motionLight from '@/assets/brand/animated-tools-on-light.svg'
import lockupColour from '@/assets/brand/socle-tools-colour.svg'
import lockupReversed from '@/assets/brand/socle-tools-reversed.svg'
import { APP_VERSION } from '@/lib/app-version'
import { useFluent } from '@/lib/i18n/context'
import { usePrefersReducedMotion } from '@/lib/motion'
import { useResolvedTheme } from '@/lib/theme'

// The logo animation lasts 2 s and the grid settles with it; the splash then fades out.
const SPLASH_MS = 2800
const FADE_MS = 300

export function Splash({ onDone }: { onDone: () => void }) {
  const { t } = useFluent()
  const dark = useResolvedTheme() === 'dark'
  const reducedMotion = usePrefersReducedMotion()
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const fade = setTimeout(() => {
      setLeaving(true)
    }, SPLASH_MS)
    const done = setTimeout(onDone, SPLASH_MS + FADE_MS)
    return () => {
      clearTimeout(fade)
      clearTimeout(done)
    }
  }, [onDone])

  const animation = dark ? motionDark : motionLight
  const lockup = dark ? lockupReversed : lockupColour

  return (
    <div
      data-leaving={leaving}
      className="splash fixed inset-0 z-[var(--z-modal)] flex items-center justify-center overflow-hidden"
    >
      {reducedMotion ? null : <span className="splash-frame" aria-hidden />}
      <img
        src={reducedMotion ? lockup : animation}
        alt={t('app-name')}
        className={
          reducedMotion ? 'relative w-[300px] max-w-[70%]' : 'relative -mt-[8%] w-[300px] max-w-[70%]'
        }
      />
      <span className="splash-version absolute inset-x-0 bottom-6 text-center font-mono text-sm tracking-[0.04em]">
        {t('about-version', { version: APP_VERSION })}
      </span>
    </div>
  )
}
