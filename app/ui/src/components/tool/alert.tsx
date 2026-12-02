import { CircleAlert, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type AlertTone = 'info' | 'warning' | 'error'

const TONES: Record<AlertTone, { className: string; icon: LucideIcon }> = {
  info: { className: 'bg-primary-soft text-primary-soft-foreground', icon: ShieldCheck },
  warning: { className: 'bg-warning/12 text-warning-text', icon: TriangleAlert },
  error: { className: 'bg-destructive/10 text-destructive-text', icon: CircleAlert },
}

interface AlertProps {
  tone: AlertTone
  title?: string
  children: ReactNode
}

export function Alert({ tone, title, children }: AlertProps) {
  const { className, icon: Icon } = TONES[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn('flex items-start gap-3 rounded-xl px-3.5 py-3 text-[13px]', className)}
    >
      <Icon className="mt-px size-4 flex-none" aria-hidden />
      <div>
        {title ? <b className="block font-semibold">{title}</b> : null}
        <span className="opacity-90">{children}</span>
      </div>
    </div>
  )
}
