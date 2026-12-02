import { Check, ChevronDown, Globe } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { useFluent } from '@/lib/i18n/context'
import { LOCALE_CODES, LOCALES, type LocaleCode } from '@/lib/i18n/locales'
import { useSettingsStore } from '@/lib/stores/settings'

interface LanguageMenuProps {
  compact?: boolean
  align?: 'start' | 'end'
  variant?: 'outline' | 'ghost'
}

export function LanguageMenu({ compact = false, align = 'start', variant = 'outline' }: LanguageMenuProps) {
  const { t, locale } = useFluent()
  const setLanguage = useSettingsStore((state) => state.setLanguage)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(() => Math.max(0, LOCALE_CODES.indexOf(locale)))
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

  function choose(code: LocaleCode): void {
    setLanguage(code)
    close(true)
  }

  function openMenu(): void {
    setActive(Math.max(0, LOCALE_CODES.indexOf(locale)))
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
      setActive((active + 1) % LOCALE_CODES.length)
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((active - 1 + LOCALE_CODES.length) % LOCALE_CODES.length)
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(LOCALE_CODES[active])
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
        aria-label={t('language-trigger', { language: LOCALES[locale].name })}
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
        {compact ? <Globe className="size-4" aria-hidden /> : null}
        <span>{LOCALES[locale].name}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </button>

      {open ? (
        <div
          className={cn(
            'absolute top-[calc(100%+6px)] z-30 min-w-[220px] rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg',
            align === 'end' ? 'end-0' : 'start-0',
          )}
        >
          <div
            ref={list}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={t('language-menu')}
            aria-activedescendant={`${listId}-${LOCALE_CODES[active]}`}
            onKeyDown={onListKeyDown}
            className="focus:outline-none"
          >
            {LOCALE_CODES.map((code, index) => {
              const selected = code === locale
              return (
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- focus stays on the listbox (aria-activedescendant), which handles the keyboard.
                <div
                  key={code}
                  id={`${listId}-${code}`}
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    choose(code)
                  }}
                  onMouseEnter={() => {
                    setActive(index)
                  }}
                  className={cn(
                    'flex cursor-default items-center gap-2.5 rounded-sm px-2.5 py-[7px]',
                    index === active && 'bg-accent',
                  )}
                >
                  <span className="font-medium">{LOCALES[code].name}</span>
                  <Check
                    className={cn('ms-auto size-4 text-primary', !selected && 'opacity-0')}
                    aria-hidden
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-1 border-t border-border px-2.5 pt-2 pb-1.5 text-xs text-muted-foreground">
            {t('language-more')}
          </div>
        </div>
      ) : null}
    </div>
  )
}
