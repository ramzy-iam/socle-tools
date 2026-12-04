import { Link } from '@tanstack/react-router'
import { AlertTriangle, Bot, Check, FileText, FolderOpen, Info, Lock, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { EngineError, Job, JobItem } from '@/lib/api/api'
import { findTool, isCompressingTool } from '@/lib/catalog'
import { errorArgs, errorMessageKey } from '@/lib/errors'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { fileName, remainingMinutes } from './format'

interface JobRowProps {
  job: Job
  busy: boolean
  /** The code Rust refused the last action on this row with; the row translates it. */
  rowError: EngineError | null
  onCancel(job: Job): void
  onRetry(job: Job): void
  onReveal(job: Job): void
}

const VISIBLE_OUTPUTS = 5

export function JobRow({ job, busy, rowError, onCancel, onRetry, onReveal }: JobRowProps) {
  const translator = useFluent()
  const { t } = translator
  const tool = findTool(job.toolId)
  const toolName = tool ? t(tool.tool.nameKey) : job.toolId
  const ToolIcon = tool?.tool.icon ?? FileText
  const failedItems = job.items.filter((item) => item.state === 'failed')
  const notices = job.items.filter((item): item is JobItem & { notice: EngineError } => item.notice !== null)
  const outputs = job.items.filter((item): item is JobItem & { output: string } => item.output !== null)
  const active = job.state === 'queued' || job.state === 'running'
  const progress = job.items.find((item) => item.progress !== null)?.progress ?? null
  const indeterminate = job.state === 'queued' || progress === null
  const minutesLeft = active ? remainingMinutes(job) : null
  const saved = savedSizes(job)
  const status = statusOf(job, failedItems.length > 0, ToolIcon)

  return (
    <li className="flex flex-col gap-2.5 border-t border-border px-[18px] py-4 first:border-t-0">
      <div className="flex items-center gap-3">
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-[9px] ${status.tone}`}>
          <status.icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block truncate font-semibold">{title(job, t, failedItems.length)}</b>
          <span className="text-xs text-muted-foreground">
            {job.state === 'failed' && job.error
              ? `${toolName} · ${describeError(job.error, t, fallbackName(job))}`
              : toolName}
          </span>
        </div>
        {job.origin === 'assistant' ? (
          <span className="inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-2 text-xs font-semibold text-primary-soft-foreground">
            <Bot className="size-[13px]" aria-hidden />
            {t('queue-assistant')}
          </span>
        ) : null}
        {active ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onCancel(job)}>
            {t('queue-cancel')}
          </Button>
        ) : null}
        {failedItems.length > 0 ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => onRetry(job)}>
            <RotateCcw className="size-4" aria-hidden />
            {t('queue-retry', { count: failedItems.length })}
          </Button>
        ) : null}
        {job.state === 'done' && outputs.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={() => onReveal(job)}>
            <FolderOpen className="size-4" aria-hidden />
            {t('queue-show-in-folder')}
          </Button>
        ) : null}
        {job.state === 'failed' ? (
          <Button asChild variant="ghost" size="sm">
            <Link to="/settings/about">{t('queue-report')}</Link>
          </Button>
        ) : null}
      </div>

      {active ? (
        <div
          role="progressbar"
          aria-label={t('queue-progress-label', { tool: toolName })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={indeterminate ? undefined : progress}
          aria-valuetext={
            indeterminate
              ? job.state === 'queued'
                ? t('queue-waiting')
                : t('queue-working')
              : t('queue-progress', { percent: progress })
          }
          className="h-1.5 overflow-hidden rounded-full bg-secondary"
        >
          {indeterminate ? (
            <div className="queue-progress-indeterminate h-full w-1/3 rounded-full bg-primary" />
          ) : (
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          )}
        </div>
      ) : null}

      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span className={saved ? 'font-mono font-medium text-success-text' : undefined}>
          {saved
            ? `${formatBytes(saved.before, translator)} → ${formatBytes(saved.after, translator)}`
            : active
              ? metaLeft(job, t, progress)
              : ''}
        </span>
        <span>
          {job.state === 'queued'
            ? t('queue-state-queued')
            : active
              ? minutesLeft === null
                ? t('queue-working')
                : t('queue-time-left', { count: minutesLeft })
              : t(`queue-state-${job.state}`)}
        </span>
      </div>

      {job.state !== 'failed' && failedItems.length > 0 ? (
        <ul className="ms-11 flex flex-col gap-1.5 text-[13px]">
          {failedItems.map((item) => (
            <li key={item.path} className="flex items-center gap-2 text-destructive-text">
              <X className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">
                {t('queue-item-failed', {
                  reason: item.error
                    ? describeError(item.error, t, fileName(item.path))
                    : t('queue-state-failed'),
                })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div role="status" className="ms-11 text-[13px]">
        {rowError ? (
          <ul className="flex flex-col gap-1.5">
            <li className="flex items-center gap-2 text-destructive-text">
              <X className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">{describeError(rowError, t)}</span>
            </li>
          </ul>
        ) : null}
      </div>

      {job.state === 'done' && outputs.length > 0 ? <OutputList items={outputs} /> : null}

      {notices.length > 0 ? (
        <ul className="ms-11 flex flex-col gap-1.5 text-[13px] text-muted-foreground">
          {notices.map((item) => (
            <li key={item.path} className="flex items-start gap-2">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0">{describeError(item.notice, t, fileName(item.path))}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {job.state === 'failed' && job.error ? (
        <div className="ms-11 text-[13px]">
          <details>
            <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              {t('queue-details')}
            </summary>
            <pre className="mt-1.5 whitespace-pre-wrap font-mono text-xs text-muted-foreground">
              {details(job.error, t)}
            </pre>
          </details>
        </div>
      ) : null}
    </li>
  )
}

function OutputList({ items }: { items: (JobItem & { output: string })[] }) {
  const translator = useFluent()
  const { t } = translator
  const rows = items.flatMap((item) => item.outputs.map((output) => ({ item, output })))
  const list = (
    <ul className="flex flex-col gap-1.5">
      {rows.map(({ item, output }) => (
        <li key={output.path} className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">{fileName(output.path)}</span>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {output.size === null ? '' : formatBytes(output.size, translator)}
            </span>
          </div>
          {output.keptOriginal ? (
            <span className="text-xs text-muted-foreground">{t('queue-item-kept-original')}</span>
          ) : null}
          {item.largerThanOriginal ? (
            <span className="text-xs text-muted-foreground">{t('queue-item-larger-than-original')}</span>
          ) : null}
        </li>
      ))}
    </ul>
  )

  return (
    <div className="ms-11 text-[13px]">
      {rows.length > VISIBLE_OUTPUTS ? (
        <details>
          <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            {t('queue-outputs', { count: rows.length })}
          </summary>
          <div className="mt-1.5">{list}</div>
        </details>
      ) : (
        list
      )}
    </div>
  )
}

function statusOf(job: Job, someItemsFailed: boolean, ToolIcon: typeof FileText) {
  if (job.state === 'cancelled') {
    return { icon: X, tone: 'bg-muted text-muted-foreground' }
  }
  if (job.state === 'failed') {
    return {
      icon: job.error?.code === 'pdf-encrypted' ? Lock : AlertTriangle,
      tone: 'bg-destructive/12 text-destructive-text',
    }
  }
  if (someItemsFailed) {
    return { icon: AlertTriangle, tone: 'bg-warning/15 text-warning-text' }
  }
  if (job.state === 'done') {
    return { icon: Check, tone: 'bg-success/15 text-success-text' }
  }
  return { icon: ToolIcon, tone: 'bg-primary-soft text-primary-soft-foreground' }
}

function title(job: Job, t: Translator['t'], failed: number): string {
  if (job.title && job.items.length === 1) {
    return job.title
  }
  if (job.items.length === 1 && job.items[0]) {
    return fileName(job.items[0].path)
  }
  const done = job.items.filter((item) => item.state === 'done').length
  if (failed > 0 && job.state !== 'cancelled') {
    return t('queue-batch-partial', { done, total: job.items.length })
  }
  return t('queue-batch-count', { count: job.items.length })
}

function metaLeft(job: Job, t: Translator['t'], progress: number | null): string {
  if (job.state === 'queued') {
    return t('queue-waiting')
  }
  return progress === null ? t('queue-working') : t('queue-progress', { percent: progress })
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

function fallbackName(job: Job): string | undefined {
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
