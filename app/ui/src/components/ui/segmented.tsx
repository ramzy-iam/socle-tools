import type { LucideIcon } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

interface SegmentedProps<T extends string> {
  label: string
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
}

export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const current = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  function select(index: number): void {
    onChange(options[index].value)
    buttons.current[index]?.focus()
  }

  function move(step: number): void {
    select((current + step + options.length) % options.length)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (options.length === 0) {
      return
    }
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault()
        move(1)
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault()
        move(-1)
        break
      case 'Home':
        event.preventDefault()
        select(0)
        break
      case 'End':
        event.preventDefault()
        select(options.length - 1)
        break
      default:
        break
    }
  }

  return (
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving focus: the selected radio inside the group is the tab stop.
    <div
      role="radiogroup"
      aria-label={label}
      className="flex w-full flex-wrap items-center gap-0.5 rounded-md border border-input bg-muted p-[3px]"
      onKeyDown={onKeyDown}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            ref={(element) => {
              buttons.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onChange(option.value)
            }}
            className={cn(
              'inline-flex h-8 flex-auto items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none',
              selected &&
                'border border-border bg-surface-raised text-foreground shadow-sm dark:border-neutral-600 dark:bg-neutral-700 dark:font-semibold dark:text-neutral-0',
            )}
          >
            {Icon ? <Icon className="size-[15px]" aria-hidden /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
