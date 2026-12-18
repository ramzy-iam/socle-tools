import { CircleAlert, FolderOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import lockupColour from '@/assets/brand/socle-tools-colour.svg'
import lockupReversed from '@/assets/brand/socle-tools-reversed.svg'
import { EmailReportLink } from '@/components/email-report-link'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/api'
import { errorMessageKey } from '@/lib/errors'
import { useFluent } from '@/lib/i18n/context'
import { openReport, REPOSITORY_URL } from '@/lib/report'
import { useAppUpdateStore } from '@/lib/stores/app-update'
import { useResolvedTheme } from '@/lib/theme'

export function AboutScreen() {
  const { t } = useFluent()
  const lockup = useResolvedTheme() === 'dark' ? lockupReversed : lockupColour
  const [licenceError, setLicenceError] = useState<string | null>(null)
  const [version, setVersion] = useState<string | null>(null)
  const [downloadSupport, setDownloadSupport] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [updateResult, setUpdateResult] = useState<
    { kind: 'latest' } | { kind: 'found'; version: string } | { kind: 'error'; code: string } | null
  >(null)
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
        <div className="flex flex-wrap items-center gap-3.5">
          <img src={lockup} alt={t('app-name')} className="h-[26px] w-auto" />
          {version !== null ? (
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
              {t('about-version', { version })}
            </span>
          ) : null}
        </div>
        {downloadSupport !== null ? (
          <p className="text-sm text-muted-foreground">
            {t('about-download-support', { version: downloadSupport })}
          </p>
        ) : null}
        <p className="text-muted-foreground">{t('about-licence')}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => void openLicences()}>
            {t('about-third-party-licences')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void api.open_external(REPOSITORY_URL)
            }}
          >
            {t('about-source-code')}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            disabled={checkingUpdate}
            onClick={() => void checkForUpdates()}
          >
            {t('update-check')}
          </Button>
        </div>
        {updateResult?.kind === 'latest' ? (
          <p role="status" className="text-sm text-success-text">
            {t('update-latest')}
          </p>
        ) : null}
        {updateResult?.kind === 'found' ? (
          <button
            type="button"
            onClick={openUpdateDialog}
            className="text-start text-sm text-primary underline-offset-4 hover:underline"
          >
            {t('update-found', { version: updateResult.version })}
          </button>
        ) : null}
        {updateResult?.kind === 'error' ? (
          <p role="alert" className="text-sm text-destructive-text">
            {t(errorMessageKey(updateResult.code))}
          </p>
        ) : null}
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
