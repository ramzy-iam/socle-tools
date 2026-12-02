import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type SwitchProps = Omit<ComponentProps<'button'>, 'role' | 'onClick'> & {
  checked: boolean
  onCheckedChange(checked: boolean): void
}

// shadcn/ui Switch, restyled with the Socle tokens (see the prototype's .switch).
export function Switch({ checked, onCheckedChange, className, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        checked ? 'bg-primary' : 'bg-input',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'block size-5 rounded-full bg-primary-foreground shadow-sm transition-transform duration-200 ease-out',
          checked && 'translate-x-4',
        )}
      />
    </button>
  )
}
