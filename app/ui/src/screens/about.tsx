import { CircleAlert, CircleArrowDown, CircleCheck, FolderOpen, LoaderCircle, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import lockupColour from '@/assets/brand/socle-tools-colour.svg'
import lockupReversed from '@/assets/brand/socle-tools-reversed.svg'
import { EmailReportLink } from '@/components/email-report-link'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { api } from '@/lib/api/api'
import { errorMessageKey } from '@/lib/errors'
import { useFluent } from '@/lib/i18n/context'
import { openReport, REPOSITORY_URL } from '@/lib/report'
import { useAppUpdateStore } from '@/lib/stores/app-update'
import { useResolvedTheme } from '@/lib/theme'

type UpdateResult = { kind: 'latest' } | { kind: 'found'; version: string } | { kind: 'error'; code: string }

const LINK =
  'rounded-sm underline underline-offset-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

export function AboutScreen() {
  const { t } = useFluent()
  const lockup = useResolvedTheme() === 'dark' ? lockupReversed : lockupColour
  const [licenceError, setLicenceError] = useState<string | null>(null)
  const [version, setVersion] = useState<string | null>(null)
  const [downloadSupport, setDownloadSupport] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateResult | null>(null)
  const openUpdateDialog = useAppUpdateStore((state) => state.openDialog)

  useEffect(() => {
    let active = true
    void api.app_version().then((value) => {
      if (active) {
        setVersion(value)
      }
    })
    void api.download_support_version().then(
      (value) => {
        if (active) {
          setDownloadSupport(value)
        }
      },
      (error: unknown) => {
        // The download part's version cannot be read; About still opens without that line.
        console.error('download support version not read', error)
      },
    )
    return () => {
      active = false
    }
  }, [])

  async function openLicences(): Promise<void> {
    setLicenceError(null)
    try {
      await api.open_third_party_licenses()
    } catch (error) {
      setLicenceError(typeof error === 'string' ? error : 'unknown')
    }
  }

  async function copyDiagnosticInfo(): Promise<void> {
    if (version === null) {
      return
    }
    try {
      const [system, logs] = await Promise.all([api.system_info(), api.recent_logs()])
      await navigator.clipboard.writeText(t('about-diagnostic-info', { version, system, logs }))
      setCopyState('copied')
    } catch (error) {
      // The clipboard can be refused, or the logs unreadable: say so, the logs folder still opens.
      console.error('diagnostic info not copied', error)
      setCopyState('failed')
    }
  }

  async function checkForUpdates(): Promise<void> {
    setCheckingUpdate(true)
    setUpdateResult(null)
    try {
      const update = await api.check_app_update()
      if (update === null) {
        setUpdateResult({ kind: 'latest' })
        return
      }
      useAppUpdateStore.getState().announce(update)
      setUpdateResult({ kind: 'found', version: update.version })
    } catch (rejection) {
      setUpdateResult({
        kind: 'error',
        code: typeof rejection === 'string' ? rejection : 'update-check-failed',
      })
    } finally {
      setCheckingUpdate(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
        <img src={lockup} alt={t('app-name')} className="h-[26px] w-fit" />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            {version !== null ? (
              <b className="text-[length:var(--text-md)] font-semibold">{t('about-version', { version })}</b>
            ) : null}
            <UpdateStatus result={updateResult} onSee={openUpdateDialog} />
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={checkingUpdate}
            onClick={() => void checkForUpdates()}
          >
            {checkingUpdate ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-4" aria-hidden />
            )}
            {checkingUpdate ? t('update-checking') : t('update-check')}
          </Button>
        </div>
        <div className="-mx-5 h-px bg-border" />
        {downloadSupport !== null ? (
          <p className="text-sm text-muted-foreground">
            {t('about-download-support', { version: downloadSupport })}
          </p>
        ) : null}
        <p className="text-muted-foreground">{t('about-licence')}</p>
        <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
          <button type="button" className={LINK} onClick={() => void openLicences()}>
            {t('about-third-party-licences')}
          </button>
          <span aria-hidden>·</span>
          <button
            type="button"
            className={LINK}
            onClick={() => {
              void api.open_external(REPOSITORY_URL)
            }}
          >
            {t('about-source-code')}
          </button>
        </div>
        {licenceError ? (
          <p role="alert" className="text-sm text-destructive-text">
            {t(errorMessageKey(licenceError))}
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
        <h2 className="text-base font-semibold">{t('about-problem-title')}</h2>
        <p className="text-muted-foreground">{t('about-problem-description')}</p>
        <div>
          <Button
            onClick={() => {
              void openReport()
            }}
          >
            <CircleAlert className="size-4" aria-hidden />
            {t('about-report')}
          </Button>
          <EmailReportLink className="mt-2.5" />
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-[0_0_0_1px_var(--border)]">
        <h2 className="text-base font-semibold">{t('storage-logs-name')}</h2>
        <p className="text-muted-foreground">{t('storage-logs-description')}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void api.open_logs_folder()
            }}
          >
            <FolderOpen className="size-4" aria-hidden />
            {t('about-open-logs')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void copyDiagnosticInfo()}>
            {t('about-copy-diagnostic-info')}
          </Button>
        </div>
        {copyState === 'copied' ? (
          <p role="status" className="text-sm text-success-text">
            {t('about-copied')}
          </p>
        ) : null}
        {copyState === 'failed' ? (
          <p role="alert" className="text-sm text-destructive-text">
            {t('about-copy-failed')}
          </p>
        ) : null}
      </section>
    </div>
  )
}

// The line under the version: what the last check found, nothing before a check.
function UpdateStatus({ result, onSee }: { result: UpdateResult | null; onSee(): void }) {
  const { t } = useFluent()
  if (result === null) {
    return null
  }
  if (result.kind === 'latest') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
        {t('update-latest')}
      </p>
    )
  }
  if (result.kind === 'found') {
    return (
      <p role="status" className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <CircleArrowDown className="size-4 shrink-0 text-primary" aria-hidden />
        {t('update-found', { version: result.version })}
        <button type="button" className={cn(LINK, 'font-normal text-muted-foreground')} onClick={onSee}>
          {t('update-see')}
        </button>
      </p>
    )
  }
  return (
    <p role="alert" className="flex items-center gap-2 text-sm text-destructive-text">
      <CircleAlert className="size-4 shrink-0" aria-hidden />
      {t(errorMessageKey(result.code))}
    </p>
  )
}
