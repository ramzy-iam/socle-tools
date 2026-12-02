import { useNavigate } from '@tanstack/react-router'
import { CornerDownLeft, Search } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Kbd } from '@/components/ui/kbd'
import { useFluent } from '@/lib/i18n/context'
import { searchTools } from '@/lib/search'
import { shortcutModifier } from '@/lib/shortcuts'

export function HomeSearch() {
  const { t } = useFluent()
  const navigate = useNavigate()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const results = useMemo(() => searchTools(query, t).slice(0, 6), [query, t])
  const visible = open && query.trim().length > 0

  function openTool(index: number): void {
    const entry = results[index]
    if (!entry) {
      return
    }
    setOpen(false)
    setQuery('')
    void navigate({
      to: '/tools/$categoryId/$toolId',
      params: { categoryId: entry.category.id, toolId: entry.tool.id },
    })
  }

  return (
    <div className="relative w-full max-w-[520px] text-start">
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a mouse convenience that focuses the input; the keyboard reaches the input directly. */}
      <div
        className="flex h-12 cursor-text items-center gap-2 rounded-[14px] border border-input bg-surface px-3.5 text-muted-foreground shadow-[var(--shadow-md)] transition-[border-color,box-shadow] duration-150 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20"
        onClick={() => inputRef.current?.focus()}
      >
        <Search className="size-5 shrink-0" aria-hidden />
        <input
          ref={inputRef}
          role="combobox"
          aria-label={t('home-search-label')}
          aria-expanded={visible}
          aria-controls={visible ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={visible && results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder={t('home-search-placeholder')}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              if (results.length === 0) {
                return
              }
              event.preventDefault()
              const step = event.key === 'ArrowDown' ? 1 : -1
              setActive((current) => (current + step + results.length) % results.length)
            }
            if (event.key === 'Enter' && visible) {
              event.preventDefault()
              openTool(active)
            }
            if (event.key === 'Escape') {
              setQuery('')
              setOpen(false)
            }
          }}
        />
        <span className="pointer-events-none flex shrink-0 items-center gap-0.5" aria-hidden>
          <Kbd>{shortcutModifier()}</Kbd>
          <Kbd>{t('shortcut-key-search')}</Kbd>
        </span>
      </div>

      {visible ? (
        <div
          id={listId}
          role="listbox"
          aria-label={t('home-results-label')}
          className="absolute inset-x-0 top-[calc(100%+8px)] z-10 rounded-[14px] bg-popover p-1.5 text-start shadow-[0_0_0_1px_var(--border),var(--shadow-lg)]"
        >
          {results.length === 0 ? (
            <p className="px-2.5 py-2 text-sm text-muted-foreground">{t('home-search-no-results')}</p>
          ) : (
            results.map((entry, index) => {
              const Icon = entry.tool.icon
              const isActive = index === active
              return (
                <button
                  key={entry.tool.id}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  tabIndex={-1}
                  className={`flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-start hover:bg-accent ${
                    isActive ? 'bg-accent' : ''
                  }`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => openTool(index)}
                  onMouseEnter={() => setActive(index)}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t(entry.tool.nameKey)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {t(entry.tool.descriptionKey)}
                    </span>
                  </span>
                  {isActive ? (
                    <span className="shrink-0 text-muted-foreground">
                      <CornerDownLeft className="size-4" aria-hidden />
                    </span>
                  ) : null}
                </button>
              )
            })
          )}
        </div>
      ) : null}
    </div>
  )
}
