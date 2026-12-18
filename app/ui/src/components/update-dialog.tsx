import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api/api'
import { errorMessageKey } from '@/lib/errors'
import { formatBytes } from '@/lib/format-bytes'
import { useFluent } from '@/lib/i18n/context'
import { RELEASES_URL } from '@/lib/report'
import { useAppUpdateStore } from '@/lib/stores/app-update'

export function UpdateDialog() {
  const translator = useFluent()
  const { t } = translator
  const update = useAppUpdateStore((state) => state.update)
  const phase = useAppUpdateStore((state) => state.phase)
  const progress = useAppUpdateStore((state) => state.progress)
  const error = useAppUpdateStore((state) => state.error)
  const open = useAppUpdateStore((state) => state.dialogOpen)
  const closeDialog = useAppUpdateStore((state) => state.closeDialog)
  const dismiss = useAppUpdateStore((state) => state.dismiss)
  const download = useAppUpdateStore((state) => state.download)
  const install = useAppUpdateStore((state) => state.install)
  const retry = useAppUpdateStore((state) => state.retry)

  if (!update) {
    return null
  }

  const percent = progress ?? 0
  const size = update.sizeBytes === null ? null : formatBytes(update.sizeBytes, translator)
  const manual = !update.installable

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          closeDialog()
        }
      }}
    >
      <DialogContent>
        <div className="p-5 pe-12">
          <DialogTitle>{t('update-title', { version: update.version })}</DialogTitle>
          {phase === 'available' ? (
            <>
              {size !== null ? (
                <DialogDescription className="mt-1.5 text-sm">{t('update-size', { size })}</DialogDescription>
              ) : null}
              {update.notes ? (
                <p className="mt-3 max-h-40 overflow-auto text-sm whitespace-pre-wrap text-muted-foreground">
                  {update.notes}
                </p>
              ) : null}
            </>
          ) : null}
          {phase === 'downloading' ? (
            <div className="mt-3 flex flex-col gap-2">
              <div
                role="progressbar"
                aria-label={t('update-downloading-label')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={t('update-downloading', { progress: percent })}
                className="h-1.5 overflow-hidden rounded-full bg-secondary"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
                  style={{ width: `${Math.max(percent, 4)}%` }}
                />
              </div>
              <DialogDescription className="text-sm text-muted-foreground">
                {t('update-downloading', { progress: percent })}
              </DialogDescription>
            </div>
          ) : null}
          {phase === 'ready' ? (
            <DialogDescription className="mt-1.5 text-sm">{t('update-ready')}</DialogDescription>
          ) : null}
          {phase === 'failed' ? (
            <DialogDescription className="mt-3 flex items-start gap-3 rounded-xl bg-destructive/10 px-3.5 py-3 text-sm text-destructive-text">
              <CircleAlert className="mt-px size-4 flex-none" aria-hidden />
              <span className="opacity-90">{t(errorMessageKey(error ?? 'update-download-failed'))}</span>
            </DialogDescription>
          ) : null}
        </div>
        {phase !== 'downloading' ? (
          <div className="flex justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
            <Button variant="outline" onClick={dismiss}>
              {t('update-later')}
            </Button>
            {phase === 'failed' ? (
              <Button onClick={() => void retry()}>{t('update-retry')}</Button>
            ) : manual ? (
              <Button onClick={() => void api.open_external(RELEASES_URL)}>{t('update-manual')}</Button>
            ) : phase === 'ready' ? (
              <Button onClick={() => void install()}>{t('update-restart')}</Button>
            ) : (
              <Button onClick={() => void download()}>{t('update-action')}</Button>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
