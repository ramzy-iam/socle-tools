import { Monitor } from 'lucide-react'
import { useFluent } from '@/lib/i18n/context'
import { assistantNameKey } from '@/lib/assistant-labels'
import { useResolvedTheme } from '@/lib/theme'
import { ASSISTANT_LOGOS } from './assistant-logos'

const BADGE_CLASS =
  'flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-sunken text-muted-foreground shadow-[0_0_0_1px_var(--border)]'

export function AssistantBadge({ assistantId }: { assistantId: string }) {
  const { t } = useFluent()
  const resolvedTheme = useResolvedTheme()
  const logo = ASSISTANT_LOGOS[assistantId]

  if (!logo) {
    return (
      <span data-assistant-icon={assistantId} aria-hidden className={BADGE_CLASS}>
        <Monitor className="size-4" />
      </span>
    )
  }

  return (
    <span data-assistant-icon={assistantId} className={BADGE_CLASS}>
      <img
        src={resolvedTheme === 'dark' ? logo.dark : logo.light}
        alt={t(assistantNameKey(assistantId))}
        className="size-5 rounded-[3px] object-contain"
      />
    </span>
  )
}
