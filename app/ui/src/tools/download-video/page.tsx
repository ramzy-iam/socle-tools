import { Link } from '@tanstack/react-router'
import { Download, FolderOpen, Link2, Play } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/tool/alert'
import { JobStatus } from '@/components/tool/job-status'
import { Panel } from '@/components/tool/tool-page'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api, type DownloadQuality, type EngineError, type LinkAnalysis } from '@/lib/api/api'
import { errorArgs, errorMessageKey } from '@/lib/errors'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'
import type { Translator } from '@/lib/i18n/messages'
import { useSettingsStore } from '@/lib/stores/settings'
import { cn } from '@/lib/cn'
import { formatDuration, formatTimestamp } from './format'
import { qualityLabelKey, recommendedQualityId, sortQualities } from './qualities'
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

export function DownloadVideoPage() {
  const translator = useFluent()
  const t = translator.t
  const download = useDownloadJob()
  const [url, setUrl] = useState('')
  const [analysis, setAnalysis] = useState<LinkAnalysis | null>(null)
  const [checking, setChecking] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showReminder, setShowReminder] = useState(false)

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

  async function analyse(value: string): Promise<void> {
    const link = value.trim()
    if (link.length === 0) {
      return
    }
    setChecking(true)
    setShowReminder(false)
    try {
      const result = await api.analyze_link(link)
      setAnalysis(result)
      setSelectedId(result.ok ? recommendedQualityId(result.info.qualities) : null)
      if (result.ok && !useSettingsStore.getState().settings.downloadReminderSeen) {
        setShowReminder(true)
        useSettingsStore.getState().update({ downloadReminderSeen: true })
      }
    } catch {
      setAnalysis({ ok: false, error: { code: 'unknown', args: {} } })
      setSelectedId(null)
    } finally {
      setChecking(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    void analyse(url)
  }

  async function paste(): Promise<void> {
    try {
      const text = await navigator.clipboard?.readText()
      if (!text) {
        return
      }
      setUrl(text.trim())
      await analyse(text)
    } catch {
      // The clipboard can be refused; typing the link still works.
    }
  }

  return (
    <Page titleKey="tool-download-video-name" descriptionKey="download-video-subtitle">
      <form className="flex gap-2.5" onSubmit={submit}>
        <div className="flex h-10 flex-1 items-center gap-2 rounded-md border border-input bg-surface px-3 text-muted-foreground shadow-sm focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25">
          <Link2 className="size-4 flex-none" aria-hidden />
          <input
            aria-label={t('download-link-label')}
            value={url}
            onChange={(event) => {
              setUrl(event.target.value)
              setAnalysis(null)
              setSelectedId(null)
            }}
            className="min-w-0 flex-1 bg-transparent text-foreground outline-none"
          />
        </div>
        <Button type="button" variant="outline" disabled={checking} onClick={() => void paste()}>
          {t('download-paste')}
        </Button>
      </form>

      {checking ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('download-checking')}
        </p>
      ) : null}

      {analysis && !analysis.ok ? <Alert tone="error">{messageFor(analysis.error, translator)}</Alert> : null}

      {info ? (
        <Panel>
          <div className="grid grid-cols-[200px_minmax(0,1fr)] items-center gap-4">
            <div className="relative aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-pine-300 to-pine-700">
              {info.thumbnail ? (
                <img src={info.thumbnail} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <Play className="absolute inset-0 m-auto size-9 text-primary-foreground" aria-hidden />
              )}
              {info.durationSeconds === null ? null : (
                <span className="absolute end-2 bottom-2 rounded-[5px] bg-[var(--overlay)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-primary-foreground">
                  {formatTimestamp(info.durationSeconds)}
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <b className="text-md font-semibold">{info.title}</b>
              <span className="text-muted-foreground">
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
            <legend className="mb-2.5 text-[15px] font-semibold">{t('quality')}</legend>
            <div className="flex flex-col overflow-hidden rounded-xl border border-border">
              {qualities.map((quality) => {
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
                      onChange={() => setSelectedId(quality.id)}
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
                      <span className="text-[13px] text-muted-foreground">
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
                      <span className="min-w-16 text-end font-mono text-xs">
                        {formatBytes(quality.sizeBytes, translator)}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
            <span className="text-xs text-muted-foreground">{t('download-sizes-note')}</span>
          </fieldset>

          {showReminder ? (
            <Alert tone="info" title={t('download-reminder-title')}>
              {t('download-reminder')}
            </Alert>
          ) : null}

          <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
            <FolderOpen className="size-4 flex-none" aria-hidden />
            <span className="min-w-0">{t('download-saved')}</span>
            <Link
              to="/settings"
              className="ms-auto inline-flex h-8 items-center rounded-sm px-2 font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('output-folder-change')}
            </Link>
          </div>

          <JobStatus job={download.job} onCancel={() => void download.cancel()} />

          <div className="flex items-center gap-3 pt-1">
            <span className="min-w-0 flex-1 text-[13px] text-muted-foreground">{t('download-extra')}</span>
            <Button
              className="shrink-0"
              disabled={!selected || download.running}
              onClick={() => {
                if (selected) {
                  void download.start(info.url, info.title, selected.id)
                }
              }}
            >
              <Download className="size-4" aria-hidden />
              {actionLabel(selected, translator)}
            </Button>
          </div>
        </Panel>
      ) : null}
    </Page>
  )
}
