import { Folder } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { api } from '@/lib/api/api'
import { useFluent } from '@/lib/i18n/context'
import { useSettingsStore } from '@/lib/stores/settings'

export function OutputFolderSetting() {
  const { t } = useFluent()
  const outputFolder = useSettingsStore((state) => state.settings.outputFolder)
  const update = useSettingsStore((state) => state.update)
  const [picking, setPicking] = useState(false)
  const [failed, setFailed] = useState(false)

  const oneFolder = outputFolder !== null

  async function chooseFolder(): Promise<void> {
    if (picking) {
      return
    }
    setPicking(true)
    setFailed(false)
    try {
      const folder = await api.pick_folder()
      if (folder) {
        update({ outputFolder: folder })
      }
    } catch {
      setFailed(true)
    } finally {
      setPicking(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-border py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{t('output-folder-title')}</p>
        <p className="text-sm text-muted-foreground">{t('output-folder-description')}</p>
      </div>

      <div className="flex flex-col items-start gap-2 sm:items-end">
        <Segmented
          label={t('output-folder-title')}
          value={oneFolder ? 'folder' : 'originals'}
          options={[
            { value: 'originals', label: t('output-folder-originals') },
            { value: 'folder', label: t('output-folder-one') },
          ]}
          onChange={(next) => {
            if (next === 'originals') {
              update({ outputFolder: null })
              return
            }
            if (!oneFolder) {
              void chooseFolder()
            }
          }}
        />

        {outputFolder ? (
          <div className="flex w-full min-w-0 items-center gap-2 rounded-md bg-surface-sunken px-3 py-1.5">
            <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-mono text-xs" title={outputFolder}>
              {outputFolder}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={picking}
              onClick={() => void chooseFolder()}
            >
              {picking ? t('output-folder-choosing') : t('output-folder-change')}
            </Button>
          </div>
        ) : null}

        {failed ? (
          <p role="alert" className="text-sm text-destructive-text">
            {t('output-folder-error')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
