import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  AudioWaveform,
  Ban,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  FileText,
  Film,
  FolderOpen,
  Image,
  Info,
  RotateCcw,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { EmailReportLink } from '@/components/email-report-link'
import { Button } from '@/components/ui/button'
import type { EngineError, FileKind, Job, JobItem, JobState } from '@/lib/api/api'
import { findTool, isCompressingTool } from '@/lib/catalog'
import { cn } from '@/lib/cn'
import { downloadDetail } from '@/lib/download-progress'
import { errorArgs, errorMessageKey, isUnexpectedError } from '@/lib/errors'
import { kindOfPath } from '@/lib/file-kind'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { openReport } from '@/lib/report'
import { fileName, middleName, outputFolders, remainingMinutes, rowTitle, type OutputFolder } from './format'

interface JobRowProps {
  job: Job
  busy: boolean
  /** The code Rust refused the last action on this row with; the row translates it. */
  rowError: EngineError | null
  onCancel(job: Job): void
  onRetry(job: Job): void
  onReveal(job: Job, path: string): void
  onRemove(job: Job): void
}

const VISIBLE_OUTPUTS = 3
const VISIBLE_FILES = 5

const KIND_ICONS: Record<FileKind, LucideIcon> = {
  pdf: FileText,
  image: Image,
  video: Film,
  audio: AudioWaveform,
  other: FileText,
}

const KIND_LABEL_KEYS: Record<FileKind, string> = {
  pdf: 'queue-kind-pdf',
  image: 'queue-kind-photo',
  video: 'queue-kind-video',
  audio: 'queue-kind-audio',
  other: 'queue-kind-file',
}

export function JobRow({ job, busy, rowError, onCancel, onRetry, onReveal, onRemove }: JobRowProps) {
  const translator = useFluent()
  const { t } = translator
  const [open, setOpen] = useState(false)
  const bodyId = useId()
  const tool = findTool(job.toolId)
  const toolName = tool ? t(tool.tool.nameKey) : job.toolId
  const ToolIcon = tool?.tool.icon ?? FileText
  const failedItems = job.items.filter((item) => item.state === 'failed')
  const failure = job.state === 'failed' ? (job.error ?? failedItems[0]?.error ?? null) : null
  const doneWithSkipped = job.state === 'done' && job.skipped > 0
  const notices = job.items.filter((item): item is JobItem & { notice: EngineError } => item.notice !== null)
  const outputs = job.items.filter((item): item is JobItem & { output: string } => item.output !== null)
  const folders = outputFolders(job)
  const active = job.state === 'queued' || job.state === 'running'
  const waiting = job.state === 'queued'
  const [first] = job.items
  const downloadItem = job.toolId === 'download-video' ? first : undefined
  const finishing = downloadItem?.finishing === true
  const progress = job.items.find((item) => item.progress !== null)?.progress ?? null
  const detail = detailOf(job, progress, downloadItem, savedSizes(job), translator)
  const summary = summaryState(job, progress, finishing, t)
  const SummaryIcon = summary.icon
  const expandable = job.items.length > 1
  const title = rowTitle(job, toolName, t)
  const downloadTitle = job.toolId === 'download-video' ? job.title : undefined
  const fullName = downloadTitle ?? (first ? fileName(first.path) : '')
  const shownName = downloadTitle ?? middleName(fullName)

  const heading = (
    <>
      <span className="flex max-w-full min-w-0 items-center gap-1.5">
        <b className="truncate text-[length:var(--text-md)] leading-snug font-semibold">{title}</b>
        {expandable ? (
          <ChevronRight
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out',
              open && 'rotate-90',
            )}
            aria-hidden
          />
        ) : null}
      </span>
      <span className="flex max-w-full min-w-0 items-center gap-1 text-sm whitespace-nowrap text-muted-foreground">
        <span className="min-w-0 truncate" title={fullName || undefined}>
          {shownName}
        </span>
        {expandable ? (
          <span className="shrink-0 group-hover:underline">
            {t('queue-and-more', { count: job.items.length - 1 })}
          </span>
        ) : null}
      </span>
    </>
  )

  return (
    <li className="group/row col-span-full grid grid-cols-subgrid items-center gap-y-3 border-t border-border py-4 first:border-t-0">
      <span className={cn('col-start-2 flex size-9 items-center justify-center rounded-md', tileTone(job))}>
        <ToolIcon className="size-[18px]" aria-hidden />
      </span>
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={() => setOpen((current) => !current)}
          className="group col-start-3 -mx-1.5 flex min-w-0 flex-col items-start gap-0.5 rounded-md px-1.5 py-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {heading}
        </button>
      ) : (
        <div className="col-start-3 flex min-w-0 flex-col items-start gap-0.5">{heading}</div>
      )}
      <span className="col-start-4 flex flex-col items-end gap-0.5 text-right text-sm whitespace-nowrap tabular-nums">
        <span className={cn('inline-flex items-center gap-2', summary.tone)}>
          {SummaryIcon ? (
            <SummaryIcon className={cn('size-[15px] shrink-0', summary.iconTone)} aria-hidden />
          ) : null}
          {summary.label}
        </span>
        {detail}
      </span>
      <div className="col-start-5 flex items-center justify-end gap-0.5">
        {active ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onCancel(job)}>
            {t('queue-cancel')}
          </Button>
        ) : null}
        {!active && job.state === 'done' && folders.length > 0 ? (
          <RevealAction job={job} folders={folders} onReveal={onReveal} />
        ) : null}
        {!active ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('queue-remove', { title })}
            title={t('queue-remove-hint')}
            disabled={busy}
            onClick={() => onRemove(job)}
            className="shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 ease-out group-hover/row:opacity-100 group-focus-within/row:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
          >
            <X className="size-4" aria-hidden />
          </Button>
        ) : null}
      </div>

      {active ? (
        <div
          role="progressbar"
          aria-label={t('queue-progress-label', { tool: toolName })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={waiting || progress === null ? undefined : progress}
          aria-valuetext={progressText(waiting, progress, finishing, t)}
          className="col-span-3 col-start-3 h-1.5 overflow-hidden rounded-full bg-secondary"
        >
          {waiting ? null : progress === null ? (
            <div className="queue-progress-indeterminate h-full w-1/3 rounded-full bg-primary" />
          ) : (
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          )}
        </div>
      ) : null}

      {expandable && open ? (
        <div id={bodyId} className="col-span-3 col-start-3 min-w-0">
          <FileList items={job.items} skippedJob={doneWithSkipped} />
          {doneWithSkipped ? (
            <div className="flex justify-end pt-3">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => onRetry(job)}>
                <RotateCcw className="size-4" aria-hidden />
                {t('queue-retry-skipped', { count: job.skipped })}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {rowError ? (
        <div
          role="status"
          className="col-span-3 col-start-3 flex items-center gap-2 text-sm text-destructive-text"
        >
          <X className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{describeError(rowError, t)}</span>
        </div>
      ) : null}

      {failure ? (
        <FailureAlert
          error={failure}
          name={firstItemName(job)}
          canRetry={failedItems.length > 0}
          busy={busy}
          onRetry={() => onRetry(job)}
        />
      ) : null}

      {job.state === 'done' && outputs.length > 0 ? <OutputList items={outputs} /> : null}

      {notices.length > 0 ? (
        <ul className="col-span-3 col-start-3 flex flex-col gap-1.5 text-sm text-muted-foreground">
          {notices.map((item) => (
            <li key={item.path} className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0">{describeError(item.notice, t, fileName(item.path))}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

// A failed job: its message in normal text, then what the user can do. Report only for an
// unexpected error; a known one already says how to fix it (JOB-05).
function FailureAlert({
  error,
  name,
  canRetry,
  busy,
  onRetry,
}: {
  error: EngineError
  name: string | undefined
  canRetry: boolean
  busy: boolean
  onRetry(): void
}) {
  const { t } = useFluent()
  return (
    <div className="col-span-3 col-start-3 flex flex-col gap-3 rounded-md bg-destructive/6 px-4 py-3.5 ring-1 ring-destructive/25 ring-inset">
      <p className="text-base leading-normal text-foreground">{describeError(error, t, name)}</p>
      <div className="flex flex-wrap items-center gap-3">
        {canRetry ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={onRetry}>
            <RotateCcw className="size-4" aria-hidden />
            {t('queue-retry')}
          </Button>
        ) : null}
        {isUnexpectedError(error.code) ? (
          <button
            type="button"
            className={LINK}
            onClick={() => {
              void openReport(error.code)
            }}
          >
            {t('queue-report')}
          </button>
        ) : null}
        <details className="text-sm open:basis-full">
          <summary className={cn(LINK, 'w-fit cursor-pointer list-none select-none')}>
            {t('queue-details')}
          </summary>
          <pre className="mt-1.5 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
            {details(error, t)}
          </pre>
        </details>
        {isUnexpectedError(error.code) ? <EmailReportLink error={error.code} className="basis-full" /> : null}
      </div>
    </div>
  )
}

const LINK =
  'rounded-sm text-sm font-medium text-muted-foreground underline underline-offset-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

function RevealAction({
  job,
  folders,
  onReveal,
}: {
  job: Job
  folders: readonly OutputFolder[]
  onReveal(job: Job, path: string): void
}) {
  const { t } = useFluent()
  const [folder] = folders
  if (folders.length === 1 && folder) {
    return (
      <Button variant="ghost" size="sm" title={folder.path} onClick={() => onReveal(job, folder.firstOutput)}>
        <FolderOpen className="size-4" aria-hidden />
        {t('queue-show-in-folder')}
      </Button>
    )
  }
  return <FoldersMenu job={job} folders={folders} onReveal={onReveal} />
}

function FoldersMenu({
  job,
  folders,
  onReveal,
}: {
  job: Job
  folders: readonly OutputFolder[]
  onReveal(job: Job, path: string): void
}) {
  const { t } = useFluent()
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="ghost" size="sm">
          <FolderOpen className="size-4" aria-hidden />
          {t('queue-show-folders')}
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="z-[var(--z-dropdown)] min-w-[220px] max-w-[340px] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {folders.map((folder) => (
            <DropdownMenu.Item
              key={folder.path}
              onSelect={() => onReveal(job, folder.firstOutput)}
              className="flex cursor-default select-none items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm font-medium outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
            >
              <FolderOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate" title={folder.path}>
                {folder.path}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {t('queue-folder-files', { count: folder.count })}
              </span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function FileList({ items, skippedJob }: { items: readonly JobItem[]; skippedJob: boolean }) {
  const translator = useFluent()
  const { t } = translator
  const { files, rest } = visibleItems(items)

  return (
    <ul className="flex flex-col border-t border-border">
      {files.map((item) => {
        const kind = kindOfPath(item.path)
        const KindIcon = KIND_ICONS[kind]
        const skipped = skippedJob && item.state === 'failed'
        const reason = skipped && item.error ? describeError(item.error, t, fileName(item.path)) : null
        return (
          <li
            key={item.path}
            className="grid grid-cols-[minmax(0,1fr)_minmax(72px,auto)_auto] items-center gap-4 border-b border-border py-2 text-sm last:border-b-0"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-2">
                <KindIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="sr-only">{t(KIND_LABEL_KEYS[kind])}</span>
                <span className="min-w-0 truncate" title={fileName(item.path)}>
                  {fileName(item.path)}
                </span>
              </span>
              {reason ? (
                <span className="truncate text-xs text-warning-text" title={reason}>
                  {reason}
                </span>
              ) : null}
            </span>
            <span className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {item.inputSize === null ? '' : formatBytes(item.inputSize, translator)}
            </span>
            <span className={itemTone(item.state, skipped)}>{itemStateLabel(item.state, skipped, t)}</span>
          </li>
        )
      })}
      {rest.map((group) => (
        <li
          key={group.state}
          className="grid grid-cols-[minmax(0,1fr)_minmax(72px,auto)_auto] items-center gap-4 border-b border-border py-2 text-sm text-muted-foreground last:border-b-0"
        >
          <span>{t('queue-rest-files', { count: group.count })}</span>
          <span />
          <span className={itemTone(group.state, skippedJob)}>
            {itemStateLabel(group.state, skippedJob, t)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function OutputList({ items }: { items: (JobItem & { output: string })[] }) {
  const translator = useFluent()
  const { t } = translator
  const [showAll, setShowAll] = useState(false)
  const rows = items.flatMap((item) => item.outputs.map((output) => ({ item, output })))
  const shown = showAll ? rows : rows.slice(0, VISIBLE_OUTPUTS)
  const hidden = rows.length - shown.length

  return (
    <ul className="col-span-3 col-start-3 flex min-w-0 flex-col text-sm">
      {shown.map(({ item, output }) => {
        const KindIcon = KIND_ICONS[kindOfPath(output.path)]
        return (
          <li key={output.path} className="flex flex-col gap-0.5 py-1">
            <div className="flex items-center gap-2.5">
              <KindIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium" title={fileName(output.path)}>
                {fileName(output.path)}
              </span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {output.size === null ? '' : formatBytes(output.size, translator)}
              </span>
            </div>
            {output.keptOriginal ? (
              <span className="ps-6.5 text-xs text-muted-foreground">{t('queue-item-kept-original')}</span>
            ) : null}
            {item.largerThanOriginal ? (
              <span className="ps-6.5 text-xs text-muted-foreground">
                {t('queue-item-larger-than-original')}
              </span>
            ) : null}
          </li>
        )
      })}
      {hidden > 0 ? (
        <li className="py-1 ps-6.5">
          <button type="button" className={LINK} onClick={() => setShowAll(true)}>
            {t('queue-and-more', { count: hidden })}
          </button>
        </li>
      ) : null}
    </ul>
  )
}

function visibleItems(items: readonly JobItem[]): {
  files: JobItem[]
  rest: { state: JobState; count: number }[]
} {
  if (items.length <= VISIBLE_FILES) {
    return { files: [...items], rest: [] }
  }
  const chosen = [
    ...items.filter((item) => item.state === 'failed'),
    ...items.filter((item) => item.state === 'running'),
  ].slice(0, VISIBLE_FILES)
  const inChosen = new Set(chosen)
  for (const item of items) {
    if (chosen.length === VISIBLE_FILES) {
      break
    }
    if (!inChosen.has(item)) {
      chosen.push(item)
      inChosen.add(item)
    }
  }
  return { files: chosen, rest: grouped(items.filter((item) => !inChosen.has(item))) }
}

const STATE_ORDER: readonly JobState[] = ['failed', 'running', 'queued', 'done', 'cancelled']

function grouped(items: readonly JobItem[]): { state: JobState; count: number }[] {
  return STATE_ORDER.map((state) => ({
    state,
    count: items.filter((item) => item.state === state).length,
  })).filter((group) => group.count > 0)
}

interface Summary {
  label: string
  tone: string
  icon: LucideIcon | null
  iconTone?: string
}

function summaryState(job: Job, progress: number | null, finishing: boolean, t: Translator['t']): Summary {
  if (job.state === 'queued') {
    return { label: t('queue-state-queued'), tone: 'font-medium text-muted-foreground', icon: Clock }
  }
  if (job.state === 'running') {
    const tone = 'text-[length:var(--text-md)] font-bold text-foreground'
    if (finishing) {
      return { label: t('download-finishing'), tone, icon: null }
    }
    const label = progress === null ? t('queue-working') : t('queue-progress', { percent: progress })
    return { label, tone, icon: null }
  }
  if (job.state === 'failed') {
    return { label: t('queue-state-failed'), tone: 'font-semibold text-destructive-text', icon: CircleAlert }
  }
  if (job.state === 'cancelled') {
    return { label: t('queue-state-cancelled'), tone: 'font-medium text-muted-foreground', icon: Ban }
  }
  return {
    label: t('queue-state-done'),
    tone: 'font-semibold text-foreground',
    icon: CircleCheck,
    iconTone: 'text-success',
  }
}

// The second line under the state: the time left, the files skipped or the size gained.
// A failure has none: its message sits in the alert under the row.
function detailOf(
  job: Job,
  progress: number | null,
  downloadItem: JobItem | undefined,
  gain: { before: number; after: number } | null,
  translator: Translator,
): ReactNode {
  const { t } = translator
  if (job.state === 'running') {
    const text = runningDetail(job, progress, downloadItem, translator)
    return text ? <span className="text-muted-foreground">{text}</span> : null
  }
  if (job.state === 'done' && job.skipped > 0) {
    return (
      <span className="text-warning-text">
        {t('queue-files-skipped', { skipped: job.skipped, total: job.items.length })}
      </span>
    )
  }
  if (job.state === 'done' && gain) {
    const percent = Math.round((1 - gain.after / gain.before) * 100)
    return (
      <span className="flex items-center gap-1.5">
        <span className="text-muted-foreground">
          {formatBytes(gain.before, translator)} → {formatBytes(gain.after, translator)}
        </span>
        {percent > 0 ? (
          <span className="font-bold text-success-text">{t('queue-size-gain', { percent })}</span>
        ) : null}
      </span>
    )
  }
  return null
}

function runningDetail(
  job: Job,
  progress: number | null,
  downloadItem: JobItem | undefined,
  translator: Translator,
): string | null {
  if (job.toolId === 'download-video') {
    return downloadDetail(downloadItem, translator)
  }
  if (progress === null) {
    return null
  }
  const minutes = remainingMinutes(job)
  return minutes === null ? null : translator.t('queue-time-left', { count: minutes })
}

function tileTone(job: Job): string {
  if (job.state === 'running') {
    return 'bg-primary-soft text-primary-soft-foreground'
  }
  return 'bg-surface-sunken text-muted-foreground'
}

function itemStateLabel(state: JobState, skipped: boolean, t: Translator['t']): string {
  if (state === 'running') {
    return t('queue-working')
  }
  if (state === 'failed' && skipped) {
    return t('queue-state-skipped')
  }
  return t(`queue-state-${state}`)
}

function itemTone(state: JobState, skipped: boolean): string {
  if (state === 'failed' && skipped) {
    return 'text-right font-semibold whitespace-nowrap text-warning-text'
  }
  if (state === 'failed') {
    return 'text-right font-semibold whitespace-nowrap text-destructive-text'
  }
  if (state === 'queued' || state === 'cancelled') {
    return 'text-right font-medium whitespace-nowrap text-muted-foreground'
  }
  return 'text-right font-medium whitespace-nowrap text-foreground'
}

function progressText(
  waiting: boolean,
  progress: number | null,
  finishing: boolean,
  t: Translator['t'],
): string {
  if (waiting) {
    return t('queue-waiting')
  }
  if (finishing) {
    return t('download-finishing')
  }
  if (progress === null) {
    return t('queue-working')
  }
  return t('queue-progress', { percent: progress })
}

function savedSizes(job: Job): { before: number; after: number } | null {
  if (!isCompressingTool(job.toolId)) {
    return null
  }
  let before = 0
  let after = 0
  let count = 0
  for (const item of job.items) {
    if (item.inputSize !== null && item.outputSize !== null) {
      before += item.inputSize
      after += item.outputSize
      count += 1
    }
  }
  return count > 0 ? { before, after } : null
}

function firstItemName(job: Job): string | undefined {
  const [item] = job.items
  return item ? fileName(item.path) : undefined
}

function describeError(error: EngineError, t: Translator['t'], fallback?: string): string {
  return t(errorMessageKey(error.code), errorArgs(error, fallback))
}

function details(error: EngineError, t: Translator['t']): string {
  const args = Object.entries(error.args).map(([key, value]) => `${key}: ${value}`)
  return [t('queue-error-code', { code: error.code }), ...args].join('\n')
}
