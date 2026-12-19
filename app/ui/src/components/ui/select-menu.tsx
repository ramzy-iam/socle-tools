import { Check, ChevronDown, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

export interface SelectMenuOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

interface SelectMenuProps<T extends string> {
  options: SelectMenuOption<T>[]
  value: T
  onChange: (value: T) => void
  // Names the list for screen readers.
  listLabel: string
  // Names the trigger, which shows the current choice.
  triggerLabel: string
  triggerIcon?: LucideIcon
  iconOnly?: boolean
  align?: 'start' | 'end'
  variant?: 'outline' | 'ghost'
}

export function SelectMenu<T extends string>({
  options,
  value,
  onChange,
  listLabel,
  triggerLabel,
  triggerIcon: TriggerIcon,
  iconOnly = false,
  align = 'start',
  variant = 'outline',
}: SelectMenuProps<T>) {
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(selectedIndex)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listId = useId()

  function close(focusTrigger: boolean): void {
    setOpen(false)
    if (focusTrigger) {
      trigger.current?.focus()
    }
  }

  function choose(choice: T): void {
    onChange(choice)
    close(true)
  }

  function openMenu(): void {
    setActive(selectedIndex)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) {
      return
    }
    list.current?.focus()

    const onPointerDown = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openMenu()
    }
  }

  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((active + 1) % options.length)
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((active - 1 + options.length) % options.length)
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(options[active].value)
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    }
    if (event.key === 'Tab') {
      close(false)
    }
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={triggerLabel}
        title={iconOnly ? triggerLabel : undefined}
        onClick={() => {
          if (open) {
            setOpen(false)
          } else {
            openMenu()
          }
        }}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          'inline-flex items-center gap-2 rounded-md font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          variant === 'outline'
            ? 'h-10 justify-between border border-border bg-surface px-4 text-sm text-foreground shadow-sm hover:bg-muted'
            : 'h-[34px] px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground',
        )}
      >
        {TriggerIcon ? <TriggerIcon className="size-4" aria-hidden /> : null}
        {iconOnly ? null : <span>{options[selectedIndex].label}</span>}
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>

      {open ? (
        <div
          className={cn(
            'absolute top-[calc(100%+6px)] z-30 min-w-[180px] rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg',
            align === 'end' ? 'end-0' : 'start-0',
          )}
        >
          <div
            ref={list}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={listLabel}
            aria-activedescendant={`${listId}-${options[active].value}`}
            onKeyDown={onListKeyDown}
            className="focus:outline-none"
          >
            {options.map((option, index) => {
              const selected = option.value === value
              const OptionIcon = option.icon
              return (
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- focus stays on the listbox (aria-activedescendant), which handles the keyboard.
                <div
                  key={option.value}
                  id={`${listId}-${option.value}`}
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    choose(option.value)
                  }}
                  onMouseEnter={() => {
                    setActive(index)
                  }}
                  className={cn(
                    'flex cursor-default items-center gap-2.5 rounded-sm px-2.5 py-[7px]',
                    index === active && 'bg-accent',
                  )}
                >
                  {OptionIcon ? <OptionIcon className="size-4 text-muted-foreground" aria-hidden /> : null}
                  <span className="font-medium whitespace-nowrap">{option.label}</span>
                  <Check
                    className={cn('ms-auto size-4 text-primary', !selected && 'opacity-0')}
                    aria-hidden
                  />
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
