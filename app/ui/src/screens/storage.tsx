import { Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { api, type StorageCategoryId, type StorageUsage } from '@/lib/api/api'
import { cn } from '@/lib/cn'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'

interface CategoryCopy {
  name: string
  description: string
  legend: string
  swatch: string
}

const CATEGORY_COPY: Record<StorageCategoryId, CategoryCopy> = {
  components: {
    name: 'storage-components-name',
    description: 'storage-components-description',
    legend: 'storage-legend-components',
    swatch: 'bg-pine-400',
  },
  temporary: {
    name: 'storage-temporary-name',
    description: 'storage-temporary-description',
    legend: 'storage-legend-temporary',
    swatch: 'bg-pine-300',
  },
  logs: {
    name: 'storage-logs-name',
    description: 'storage-logs-description',
    legend: 'storage-legend-logs',
    swatch: 'bg-pine-200',
  },
  'job-history': {
    name: 'storage-job-history-name',
    description: 'storage-job-history-description',
    legend: 'storage-legend-job-history',
    swatch: 'bg-border-strong',
  },
  'assistant-activity': {
    name: 'storage-assistant-activity-name',
    description: 'storage-assistant-activity-description',
    legend: 'storage-legend-assistant-activity',
    swatch: 'bg-muted-foreground/50',
  },
  essential: {
    name: 'storage-essential-name',
    description: 'storage-essential-description',
    legend: 'storage-legend-essential',
    swatch: 'bg-pine-700',
  },
}

const PANEL = 'rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]'

type Notice = { kind: 'done'; bytes: number } | { kind: 'error' }

function reclaimableBytes(usage: StorageUsage): number {
  return usage.categories
    .filter((category) => category.removable)
    .reduce((total, category) => total + category.bytes, 0)
}

export function StorageScreen() {
  const translator = useFluent()
  const { t } = translator
  const [usage, setUsage] = useState<StorageUsage | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [pending, setPending] = useState<StorageCategoryId | 'all' | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    let active = true
    api
      .get_storage_usage()
      .then((next) => {
        if (!active) {
          return
        }
        setUsage(next)
        setLoadState('ready')
      })
      .catch(() => {
        if (!active) {
          return
        }
        setLoadState('error')
      })
    return () => {
      active = false
    }
  }, [])

  async function reload(): Promise<void> {
    setLoadState('loading')
    setNotice(null)
    try {
      setUsage(await api.get_storage_usage())
      setLoadState('ready')
    } catch {
      setLoadState('error')
    }
  }

  async function clearCategory(category: StorageCategoryId): Promise<void> {
    if (!usage || pending) {
      return
    }
    const before = reclaimableBytes(usage)
    setPending(category)
    setNotice(null)
    try {
      const next = await api.clear_storage(category)
      setUsage(next)
      setNotice({ kind: 'done', bytes: Math.max(0, before - reclaimableBytes(next)) })
    } catch {
      setNotice({ kind: 'error' })
    } finally {
      setPending(null)
    }
  }

  async function freeUpSpace(): Promise<void> {
    if (!usage || pending) {
      return
    }
    const before = reclaimableBytes(usage)
    setPending('all')
    setNotice(null)
    try {
      const next = await api.free_up_space()
      setUsage(next)
      setNotice({ kind: 'done', bytes: Math.max(0, before - reclaimableBytes(next)) })
    } catch {
      setNotice({ kind: 'error' })
    } finally {
      setPending(null)
      setConfirming(false)
    }
  }

  if (loadState === 'loading') {
    return (
      <>
        <h2 className="sr-only">{t('storage-title')}</h2>
        <section className={PANEL} aria-busy="true">
          <p className="text-base text-muted-foreground">{t('storage-loading')}</p>
        </section>
      </>
    )
  }

  if (loadState === 'error' || !usage) {
    return (
      <>
        <h2 className="sr-only">{t('storage-title')}</h2>
        <section className={PANEL}>
          <p role="alert" className="text-base text-destructive-text">
            {t('storage-load-error')}
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              void reload()
            }}
          >
            {t('storage-retry')}
          </Button>
        </section>
      </>
    )
  }

  const total = usage.categories.reduce((sum, category) => sum + category.bytes, 0)
  const reclaimable = reclaimableBytes(usage)
  const clearable = usage.categories.filter((category) => category.removable)
  const essential = usage.categories.find((category) => !category.removable)
  const busy = pending !== null

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t('storage-title')}</h2>
      <p className="sr-only">{t('storage-description')}</p>
      <section className={PANEL}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-semibold">{t('storage-total', { size: formatBytes(total, translator) })}</p>
            <p className="mt-1 max-w-[60ch] text-base text-muted-foreground">
              {t('storage-reclaimable', { size: formatBytes(reclaimable, translator) })}
            </p>
          </div>
          <Button
            onClick={() => {
              setConfirming(true)
            }}
            disabled={busy || reclaimable === 0}
          >
            {pending === 'all'
              ? t('storage-freeing')
              : reclaimable > 0
                ? t('storage-free-up', { size: formatBytes(reclaimable, translator) })
                : t('storage-free-up-none')}
          </Button>
        </div>

        <div
          className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-secondary"
          aria-hidden="true"
        >
          {usage.categories.map((category) => (
            <span
              key={category.id}
              className={cn('block h-full', CATEGORY_COPY[category.id].swatch)}
              style={{ width: `${total > 0 ? (category.bytes / total) * 100 : 0}%` }}
            />
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          {usage.categories.map((category) => (
            <span key={category.id} className="inline-flex items-center gap-1.5">
              <span
                className={cn('size-2 rounded-[3px]', CATEGORY_COPY[category.id].swatch)}
                aria-hidden="true"
              />
              {t(CATEGORY_COPY[category.id].legend)}
            </span>
          ))}
        </div>

        {notice ? (
          <p
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'mt-4 text-sm',
              notice.kind === 'error' ? 'text-destructive-text' : 'text-success-text',
            )}
          >
            {notice.kind === 'error'
              ? t('storage-error')
              : t('storage-cleared', { size: formatBytes(notice.bytes, translator) })}
          </p>
        ) : reclaimable === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">{t('storage-nothing-to-free')}</p>
        ) : null}
      </section>

      <section className={PANEL}>
        <h2 className="text-base font-semibold">{t('storage-can-be-freed')}</h2>
        <div className="mt-2">
          {clearable.map((category) => {
            const copy = CATEGORY_COPY[category.id]
            const name = t(copy.name)
            const cleared = category.bytes === 0
            const clearing = pending === category.id
            return (
              <div
                key={category.id}
                aria-busy={clearing}
                className="flex items-center gap-3.5 border-t border-border py-3.5 first:border-t-0"
              >
                <span
                  className={cn('size-2.5 shrink-0 rounded-[3px]', copy.swatch)}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{name}</p>
                  <p className="text-sm text-muted-foreground">{t(copy.description)}</p>
                </div>
                <span className="min-w-16 text-end font-mono text-sm">
                  {formatBytes(category.bytes, translator)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || cleared}
                  aria-label={t(
                    category.id === 'components'
                      ? 'storage-remove-category'
                      : 'storage-clear-category',
                    { name },
                  )}
                  onClick={() => void clearCategory(category.id)}
                >
                  {clearing
                    ? t('storage-clearing')
                    : category.id === 'components'
                      ? t('storage-remove')
                      : t('storage-clear')}
                </Button>
              </div>
            )
          })}
        </div>
      </section>

      {essential ? (
        <section className={PANEL}>
          <h2 className="text-base font-semibold">{t('storage-essential')}</h2>
          <div className="mt-2 flex items-center gap-3.5 py-3.5">
            <span
              className={cn('size-2.5 shrink-0 rounded-[3px]', CATEGORY_COPY.essential.swatch)}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t(CATEGORY_COPY.essential.name)}</p>
              <p className="text-sm text-muted-foreground">{t(CATEGORY_COPY.essential.description)}</p>
            </div>
            <span className="min-w-16 text-end font-mono text-sm">
              {formatBytes(essential.bytes, translator)}
            </span>
            <span className="inline-flex min-w-20 items-center justify-end gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" />
              {t('storage-kept')}
            </span>
          </div>
        </section>
      ) : null}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <div className="p-5 pe-12">
            <DialogTitle>
              {t('storage-confirm-title', { size: formatBytes(reclaimable, translator) })}
            </DialogTitle>
            <DialogDescription className="mt-1.5">
              {t('storage-confirm-body')}
            </DialogDescription>
          </div>
          <div className="flex justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
            <Button
              variant="outline"
              onClick={() => {
                setConfirming(false)
              }}
            >
              {t('storage-confirm-cancel')}
            </Button>
            <Button disabled={busy} onClick={() => void freeUpSpace()}>
              {pending === 'all' ? t('storage-freeing') : t('storage-confirm-action')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
