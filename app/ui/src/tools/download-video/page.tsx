import { CircleAlert, Download, Link2, Play, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/tool/alert'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel } from '@/components/tool/tool-page'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { api, type DownloadQuality, type EngineError } from '@/lib/api/api'
import { errorArgs, errorMessageKey } from '@/lib/errors'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { useSettingsStore } from '@/lib/stores/settings'
import { cn } from '@/lib/cn'
import { isMac } from '@/lib/shortcuts'
import { formatDuration } from '@/lib/format-duration'
import { formatTimestamp } from './format'
import { qualityLabelKey, recommendedQualityId, sortQualities } from './qualities'
import { useDownloadSession } from './session'
import { useDownloadJob } from './use-download-job'

function qualityTitle(quality: DownloadQuality, translator: Translator): string {
  if (quality.height === null) {
    return translator.t('download-audio-only')
  }
  const labelKey = qualityLabelKey(quality.height)
  return labelKey ? translator.t(labelKey) : `${quality.height}p`
}

function qualityDetail(quality: DownloadQuality, translator: Translator): string {
  if (quality.height === null) {
    return translator.t('download-quality-audio-detail')
  }
  return translator.t('download-quality-resolution', {
    height: String(quality.height),
    format: quality.format.toUpperCase(),
  })
}

function actionLabel(quality: DownloadQuality | null, translator: Translator): string {
  if (!quality) {
    return translator.t('download-action-idle')
  }
  const size = quality.sizeBytes === null ? null : formatBytes(quality.sizeBytes, translator)
  if (quality.height === null) {
    return size
      ? translator.t('download-action-audio', { size })
      : translator.t('download-action-audio-no-size')
  }
  const title = qualityTitle(quality, translator)
  return size
    ? translator.t('download-action', { quality: title, size })
    : translator.t('download-action-no-size', { quality: title })
}

function messageFor(error: EngineError, translator: Translator): string {
  return translator.t(errorMessageKey(error.code), errorArgs(error))
}

// The commands reject with a bare code, like the link analysis.
function rejectionError(rejection: unknown, fallback = 'component-download-failed'): EngineError {
  return { code: typeof rejection === 'string' ? rejection : fallback, args: {} }
}

type RuntimeState =
  | { phase: 'asking'; downloadBytes: number }
  | { phase: 'installing'; downloadBytes: number; receivedBytes: number; totalBytes: number }
  | { phase: 'failed'; downloadBytes: number; error: EngineError }

export function DownloadVideoPage() {
  const translator = useFluent()
  const t = translator.t
  const download = useDownloadJob()
  const url = useDownloadSession((state) => state.url)
  const analysis = useDownloadSession((state) => state.analysis)
  const selectedId = useDownloadSession((state) => state.selectedId)
  const outputFolder = useDownloadSession((state) => state.outputFolder)
  const updateSession = useDownloadSession((state) => state.update)
  const linkInput = useRef<HTMLInputElement>(null)
  const [checking, setChecking] = useState(false)
  // Only the latest link read may change the screen: an earlier, slower answer is dropped.
  const latestAnalysis = useRef(0)
  const [showReminder, setShowReminder] = useState(false)
  const [runtime, setRuntime] = useState<RuntimeState | null>(null)
  const [runtimeDismissed, setRuntimeDismissed] = useState(false)
  // What the offer came from, so a successful install resumes the right step.
  const runtimeSource = useRef<'analysis' | 'download' | null>(null)

  const info = analysis?.ok ? analysis.info : null
  const qualities = info ? sortQualities(info.qualities) : []
  const recommendedId = recommendedQualityId(qualities)
  const bestVideo = qualities.find((quality) => quality.height !== null) ?? null
  const smallestId = qualities.filter((quality) => quality.height !== null).at(-1)?.id ?? null
  const selected =
    qualities.find((quality) => quality.id === selectedId) ??
    qualities.find((quality) => quality.id === recommendedId) ??
    qualities[0] ??
    null
  // Video or audio: the kind of the chosen quality. A link without a picture offers audio only.
  const kind = selected?.height === null ? 'audio' : 'video'
  const shown = qualities.filter((quality) => (quality.height === null) === (kind === 'audio'))
  const audioId = qualities.find((quality) => quality.height === null)?.id ?? null
  // The failed download carries its reason on the first failed item, like the engine does.
  const downloadError = download.job?.error ?? download.job?.items.find((item) => item.error)?.error ?? null
  const downloadNeedsRuntime = download.job?.state === 'failed' && downloadError?.code === 'js-runtime-needed'
  // QuickTime cannot open resolutions above 1080p; only the Mac ships it.
  const showQuicktimeNote = isMac() && selected !== null && selected.height !== null && selected.height > 1080

  // Leaving with no download running resets the screen; a running one keeps its link and progress.
  const runningRef = useRef(download.running)
  useEffect(() => {
    runningRef.current = download.running
  })
  useEffect(() => {
    return () => {
      if (!runningRef.current) {
        useDownloadSession.getState().reset()
      }
    }
  }, [])

  function chooseKind(next: 'video' | 'audio'): void {
    updateSession({ selectedId: next === 'audio' ? audioId : recommendedId })
  }

  async function analyse(value: string): Promise<void> {
    const link = value.trim()
    if (link.length === 0) {
      return
    }
    // A new link replaces what the last one showed, an error included, before it is read.
    const request = ++latestAnalysis.current
    const isLatest = () => request === latestAnalysis.current
    updateSession({ analysis: null, selectedId: null, jobId: null })
    setChecking(true)
    setShowReminder(false)
    setRuntime(null)
    setRuntimeDismissed(false)
    try {
      const result = await api.analyze_link(link)
      if (!isLatest()) {
        return
      }
      updateSession({
        analysis: result,
        selectedId: result.ok ? recommendedQualityId(result.info.qualities) : null,
      })
      if (result.ok && !useSettingsStore.getState().settings.downloadReminderSeen) {
        setShowReminder(true)
        useSettingsStore.getState().update({ downloadReminderSeen: true })
      }
    } catch {
      if (isLatest()) {
        updateSession({ analysis: { ok: false, error: { code: 'unknown', args: {} } }, selectedId: null })
      }
    } finally {
      if (isLatest()) {
        setChecking(false)
      }
    }
  }

  async function offerRuntime(source: 'analysis' | 'download'): Promise<void> {
    runtimeSource.current = source
    setRuntimeDismissed(false)
    try {
      const status = await api.get_js_runtime()
      setRuntime({ phase: 'asking', downloadBytes: status.downloadBytes })
    } catch (rejection) {
      updateSession({ analysis: { ok: false, error: rejectionError(rejection) }, selectedId: null })
    }
  }

  async function installRuntime(downloadBytes: number): Promise<void> {
    setRuntime({ phase: 'installing', downloadBytes, receivedBytes: 0, totalBytes: downloadBytes })
    const stop = api.subscribe('js-runtime-progress', (event) => {
      setRuntime({
        phase: 'installing',
        downloadBytes,
        receivedBytes: event.receivedBytes,
        totalBytes: event.totalBytes,
      })
    })
    try {
      await api.install_js_runtime()
      stop()
      setRuntime(null)
      if (runtimeSource.current === 'download' && info && selectedId) {
        void download.start(info.url, info.title, selectedId, outputFolder)
      } else {
        await analyse(url)
      }
      runtimeSource.current = null
    } catch (rejection) {
      stop()
      setRuntime({ phase: 'failed', downloadBytes, error: rejectionError(rejection) })
    }
  }

  async function cancelRuntimeInstall(downloadBytes: number): Promise<void> {
    try {
      await api.cancel_js_runtime_install()
    } catch (rejection) {
      setRuntime({ phase: 'failed', downloadBytes, error: rejectionError(rejection) })
    }
  }

  function changeLink(value: string): void {
    // A link being read no longer matters once the field changes.
    latestAnalysis.current += 1
    setChecking(false)
    updateSession({ url: value, analysis: null, selectedId: null, jobId: null })
    setRuntime(null)
    setRuntimeDismissed(false)
  }

  function clearLink(): void {
    changeLink('')
    linkInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    void analyse(url)
  }

  async function paste(): Promise<void> {
    let text: string
    try {
      text = await api.read_clipboard_text()
    } catch (rejection) {
      updateSession({ analysis: { ok: false, error: rejectionError(rejection, 'clipboard-unreadable') } })
      return
    }
    updateSession({ url: text.trim() })
    await analyse(text)
  }

  return (
    <Page back titleKey="tool-download-video-name" descriptionKey="download-video-subtitle">
      <form className="flex gap-2.5" onSubmit={submit}>
        <div className="flex h-10 flex-1 items-center gap-2 rounded-md border border-input bg-surface ps-3 pe-1 text-muted-foreground shadow-sm focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
          <Link2 className="size-4 flex-none" aria-hidden />
          <input
            ref={linkInput}
            aria-label={t('download-link-label')}
            placeholder={t('download-link-placeholder')}
            value={url}
            onChange={(event) => {
              changeLink(event.target.value)
            }}
            onPaste={(event) => {
              // The field holds one link: a pasted one replaces it and is read at once.
              const pasted = event.clipboardData.getData('text').trim()
              if (pasted.length === 0) {
                return
              }
              event.preventDefault()
              changeLink(pasted)
              void analyse(pasted)
            }}
            className="min-w-0 flex-1 bg-transparent text-foreground outline-none"
          />
          {url.length > 0 ? (
            <button
              type="button"
              aria-label={t('download-link-clear')}
              onClick={clearLink}
              className="flex size-7 flex-none items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-sunken hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <Button type="button" variant="outline" disabled={checking} onClick={() => void paste()}>
          {t('download-paste')}
        </Button>
      </form>

      {checking ? (
        <Panel aria-busy="true">
          <p role="status" className="sr-only">
            {t('download-checking')}
          </p>
          <div data-testid="download-skeleton" aria-hidden className="flex flex-col gap-4">
            <div className="grid grid-cols-[200px_minmax(0,1fr)] items-center gap-4">
              <div className="aspect-video rounded-md bg-surface-sunken shadow-[inset_0_0_0_1px_var(--border)] motion-safe:animate-pulse" />
              <div className="flex min-w-0 flex-col gap-2">
                <div className="h-4 w-3/5 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
                <div className="h-3 w-2/5 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <div className="h-4 w-24 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-3 border-t border-border py-[11px] first:border-t-0"
                >
                  <span className="size-[18px] flex-none rounded-full bg-surface-sunken motion-safe:animate-pulse" />
                  <span className="h-3.5 min-w-0 flex-1 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
                  <span className="h-3.5 w-16 flex-none rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </Panel>
      ) : null}

      {analysis && !analysis.ok ? (
        <>
          <Alert tone="error">{messageFor(analysis.error, translator)}</Alert>
          {analysis.error.code === 'js-runtime-needed' ? (
            <Button onClick={() => void offerRuntime('analysis')}>{t('download-component-offer')}</Button>
          ) : null}
        </>
      ) : null}

      {info ? (
        <Panel>
          <div className="grid grid-cols-[200px_minmax(0,1fr)] items-center gap-4">
            <div
              data-testid="video-thumb"
              className="relative aspect-video overflow-hidden rounded-md bg-surface-sunken shadow-[inset_0_0_0_1px_var(--border)]"
            >
              {info.thumbnail ? (
                <img src={info.thumbnail} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <Play className="absolute inset-0 m-auto size-7 text-muted-foreground" aria-hidden />
              )}
              {info.durationSeconds === null ? null : (
                <span className="absolute end-2 bottom-2 rounded-xs bg-[var(--overlay)] px-1.5 py-0.5 text-xs font-medium tabular-nums text-primary-foreground">
                  {formatTimestamp(info.durationSeconds)}
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <b className="text-base font-semibold">{info.title}</b>
              <span className="text-muted-foreground tabular-nums">
                {bestVideo
                  ? t('download-meta', {
                      site: info.site,
                      duration: formatDuration(info.durationSeconds, translator),
                      quality: qualityTitle(bestVideo, translator),
                    })
                  : t('download-meta-audio', {
                      site: info.site,
                      duration: formatDuration(info.durationSeconds, translator),
                    })}
              </span>
            </div>
          </div>

          <fieldset className="flex min-w-0 flex-col gap-2.5">
            <legend className="mb-4 text-base font-semibold">{t('quality')}</legend>
            {bestVideo && audioId ? (
              <div className="mb-1.5">
                <Segmented<'video' | 'audio'>
                  label={t('download-kind-label')}
                  value={kind}
                  options={[
                    { value: 'video', label: t('download-kind-video') },
                    { value: 'audio', label: t('download-kind-audio') },
                  ]}
                  onChange={chooseKind}
                />
              </div>
            ) : null}
            <div className="flex flex-col overflow-hidden rounded-xl border border-border">
              {shown.map((quality) => {
                const checked = quality.id === selectedId
                return (
                  <label
                    key={quality.id}
                    className={cn(
                      'flex items-center gap-3 border-t border-border px-3.5 py-[11px] transition-colors first:border-t-0 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring',
                      checked ? 'bg-primary/6' : 'hover:bg-accent',
                    )}
                  >
                    <input
                      type="radio"
                      name="quality"
                      value={quality.id}
                      checked={checked}
                      onChange={() => updateSession({ selectedId: quality.id })}
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className={cn(
                        'flex size-[18px] flex-none items-center justify-center rounded-full border',
                        checked ? 'border-primary' : 'border-input',
                      )}
                    >
                      {checked ? <span className="size-2 rounded-full bg-primary" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-1 items-baseline gap-2.5">
                      <b className="font-semibold">{qualityTitle(quality, translator)}</b>
                      <span className="text-sm text-muted-foreground">
                        {qualityDetail(quality, translator)}
                      </span>
                    </span>
                    {quality.id === recommendedId ? (
                      <span className="inline-flex h-[22px] items-center rounded-full bg-primary-soft px-2 text-sm font-semibold text-primary-soft-foreground">
                        {t('download-recommended')}
                      </span>
                    ) : null}
                    {quality.id === smallestId ? (
                      <span className="text-xs text-muted-foreground">{t('download-smallest')}</span>
                    ) : null}
                    {quality.sizeBytes === null ? null : (
                      <span className="min-w-16 text-end text-xs tabular-nums">
                        {formatBytes(quality.sizeBytes, translator)}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
            <span className="text-xs text-muted-foreground">{t('download-sizes-note')}</span>
            {showQuicktimeNote ? (
              <span className="text-xs text-muted-foreground">{t('download-quicktime-note')}</span>
            ) : null}
          </fieldset>

          {showReminder ? (
            <Alert tone="info" title={t('download-reminder-title')}>
              {t('download-reminder')}
            </Alert>
          ) : null}

          <OutputRow
            outputFolder={outputFolder}
            onChoose={(folder) => updateSession({ outputFolder: folder })}
            emptyLabel={t('download-saved')}
          />

          <JobStatus
            job={download.job}
            onCancel={() => void download.cancel()}
            onDismiss={download.dismiss}
          />

          {downloadNeedsRuntime ? (
            <Button onClick={() => void offerRuntime('download')}>{t('download-component-offer')}</Button>
          ) : null}

          <div className="flex items-center gap-3 pt-1">
            <span className="flex-1" />
            <Button
              className="shrink-0"
              disabled={!selected || download.running}
              onClick={() => {
                if (selected) {
                  void download.start(info.url, info.title, selected.id, outputFolder)
                }
              }}
            >
              <Download className="size-4" aria-hidden />
              {actionLabel(selected, translator)}
            </Button>
          </div>
        </Panel>
      ) : null}

      <RuntimeDialog
        runtime={runtime}
        open={runtime !== null && !runtimeDismissed}
        translator={translator}
        onDismiss={() => setRuntimeDismissed(true)}
        onInstall={(downloadBytes) => void installRuntime(downloadBytes)}
        onCancel={(downloadBytes) => void cancelRuntimeInstall(downloadBytes)}
      />
    </Page>
  )
}

interface RuntimeDialogProps {
  runtime: RuntimeState | null
  open: boolean
  translator: Translator
  onDismiss(): void
  onInstall(downloadBytes: number): void
  onCancel(downloadBytes: number): void
}

function RuntimeDialog({ runtime, open, translator, onDismiss, onInstall, onCancel }: RuntimeDialogProps) {
  const { t } = translator

  if (!runtime) {
    return null
  }

  const percent =
    runtime.phase === 'installing' && runtime.totalBytes > 0
      ? Math.min(100, Math.round((runtime.receivedBytes / runtime.totalBytes) * 100))
      : 0

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          return
        }
        if (runtime.phase === 'installing') {
          onCancel(runtime.downloadBytes)
          return
        }
        onDismiss()
      }}
    >
      <DialogContent>
        <div className="p-5 pe-12">
          <DialogTitle>{t('download-component-title')}</DialogTitle>
          {runtime.phase === 'asking' ? (
            <DialogDescription className="mt-1.5 text-sm">
              {t('download-component-body', {
                size: formatBytes(runtime.downloadBytes, translator),
              })}
            </DialogDescription>
          ) : null}
          {runtime.phase === 'installing' ? (
            <div className="mt-3 flex flex-col gap-2">
              <div
                role="progressbar"
                aria-label={t('download-component-progress-label')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={t('download-component-installing', { progress: percent })}
                className="h-1.5 overflow-hidden rounded-full bg-secondary"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
                  style={{ width: `${Math.max(percent, 4)}%` }}
                />
              </div>
              <DialogDescription className="text-sm text-muted-foreground">
                {t('download-component-installing', { progress: percent })}
              </DialogDescription>
            </div>
          ) : null}
          {runtime.phase === 'failed' ? (
            <DialogDescription className="mt-3 flex items-start gap-3 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive-text">
              <CircleAlert className="mt-px size-4 flex-none" aria-hidden />
              <span className="opacity-90">{messageFor(runtime.error, translator)}</span>
            </DialogDescription>
          ) : null}
        </div>
        <div className="flex justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
          {runtime.phase === 'installing' ? (
            <Button variant="outline" onClick={() => onCancel(runtime.downloadBytes)}>
              {t('download-component-cancel')}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={onDismiss}>
                {t('download-component-not-now')}
              </Button>
              <Button onClick={() => onInstall(runtime.downloadBytes)}>
                {runtime.phase === 'failed'
                  ? t('download-component-retry')
                  : t('download-component-download')}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
