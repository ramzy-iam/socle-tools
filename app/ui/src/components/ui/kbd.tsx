import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Keyboard hint box: one key per box, the same size everywhere (AGENTS.md).
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-b-2 border-border bg-surface px-1.5 font-sans text-xs font-medium leading-none text-muted-foreground',
        className,
      )}
    >
      {children}
    </kbd>
  )
}
