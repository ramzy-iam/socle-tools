import { useId, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

function nextOptionIndex(key: string, index: number, total: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % total
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + total) % total
    case 'Home':
      return 0
    case 'End':
      return total - 1
    default:
      return null
  }
}

function focusOption(group: HTMLDivElement | null, index: number): void {
  group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[index]?.focus()
}

export interface RadioCardOption<T extends string> {
  value: T
  label: string
  hint: string
}

interface RadioCardsProps<T extends string> {
  label: string
  value: T
  options: readonly RadioCardOption<T>[]
  onChange(value: T): void
  columns?: 1 | 2
}

export function RadioCards<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = 1,
}: RadioCardsProps<T>) {
  const group = useRef<HTMLDivElement>(null)

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      className={cn('grid gap-2.5', columns === 2 ? 'grid-cols-2' : 'grid-cols-1')}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onChange(option.value)
            }}
            onKeyDown={(event) => {
              const next = nextOptionIndex(event.key, index, options.length)
              if (next === null) {
                return
              }
              event.preventDefault()
              onChange(options[next].value)
              focusOption(group.current, next)
            }}
            className={cn(
              'rounded-xl border border-border bg-surface p-3.5 text-start transition-[border-color,box-shadow]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              selected && 'border-primary ring-1 ring-primary',
            )}
          >
            <b className="block font-semibold">{option.label}</b>
            <span className="text-sm text-muted-foreground">{option.hint}</span>
          </button>
        )
      })}
    </div>
  )
}

interface SwitchProps {
  label: string
  hint?: string
  checked: boolean
  onChange(checked: boolean): void
  disabled?: boolean
}

export function Switch({ label, hint, checked, onChange, disabled }: SwitchProps) {
  const labelId = useId()

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2.5 font-medium">
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={labelId}
          disabled={disabled}
          onClick={() => {
            onChange(!checked)
          }}
          className={cn(
            'flex h-6 w-10 flex-none items-center rounded-full p-0.5 transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            'disabled:pointer-events-none disabled:opacity-45',
            checked ? 'bg-primary' : 'bg-input',
          )}
        >
          <span
            className={cn(
              'size-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out',
              checked && 'translate-x-4',
            )}
          />
        </button>
        <span id={labelId}>{label}</span>
      </div>
      {hint ? <span className="ps-[50px] text-sm text-muted-foreground">{hint}</span> : null}
    </div>
  )
}

interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange(value: string): void
  hint?: string
  error?: string | null
  suffix?: string
  inputMode?: 'numeric' | 'decimal' | 'text'
  disabled?: boolean
  maxLength?: number
}

export function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  suffix,
  inputMode = 'text',
  disabled,
  maxLength,
}: TextFieldProps) {
  const describedBy = error || hint ? `${id}-message` : undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium">
        {label}
      </label>
      <div
        className={cn(
          'flex h-10 items-center gap-2 rounded-md border border-input bg-surface px-3 shadow-sm',
          'transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20',
          error && 'border-destructive focus-within:border-destructive focus-within:ring-destructive/20',
          disabled && 'opacity-45',
        )}
      >
        <input
          id={id}
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
          }}
          inputMode={inputMode}
          disabled={disabled}
          maxLength={maxLength}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="min-w-0 flex-1 border-0 bg-transparent text-foreground outline-none"
        />
        {suffix ? <span className="font-mono text-sm text-muted-foreground">{suffix}</span> : null}
      </div>
      {error ? (
        <span id={`${id}-message`} className="text-sm text-destructive-text">
          {error}
        </span>
      ) : hint ? (
        <span id={`${id}-message`} className="text-sm text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </div>
  )
}

interface SliderProps {
  id: string
  label: string
  value: number
  min: number
  max: number
  onChange(value: number): void
  disabled?: boolean
}

export function Slider({ id, label, value, min, max, onChange, disabled }: SliderProps) {
  const percent = ((value - min) / (max - min)) * 100

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="flex items-center justify-between text-[13px] font-medium">
        {label}
        <span className="font-mono text-sm">{value}</span>
      </label>
      <div className="relative flex h-5 items-center">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            onChange(Number(event.target.value))
          }}
          className="peer absolute inset-0 w-full cursor-pointer opacity-0"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute size-[18px] -translate-x-1/2 rounded-full border-2 border-primary bg-surface-raised shadow-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background"
          style={{ left: `${percent}%` }}
        />
      </div>
    </div>
  )
}

export function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5">
      <legend className="mb-2.5 text-[15px] font-semibold">{title}</legend>
      {children}
    </fieldset>
  )
}
