import { Film } from 'lucide-react'
import { useState } from 'react'
import { RadioCards, TextField, type RadioCardOption } from '@/components/tool/controls'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { useToolJob } from '@/components/tool/use-tool-job'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { optionDefaults, type VideoCompressOptions, type VideoPreset } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

const MAX_SIZE_MB = 4000

export function CompressVideoPage() {
  const { t } = useFluent()
  const tool = useToolJob('compress-video', ['video'])
  const defaults = optionDefaults.VideoCompressOptions
  const [preset, setPreset] = useState<VideoPreset>(defaults.preset)
  const [sizeMb, setSizeMb] = useState(String(defaults.size_mb))

  const sizeValue = Number(sizeMb)
  const sizeValid = /^\d+$/.test(sizeMb.trim()) && sizeValue >= 1 && sizeValue <= MAX_SIZE_MB
  const options: VideoCompressOptions = preset === 'size' ? { preset, size_mb: sizeValue } : { preset }

  const presets: RadioCardOption<VideoPreset>[] = [
    { value: 'message', label: t('compress-video-message'), hint: t('compress-video-message-detail') },
    { value: 'email', label: t('compress-video-email'), hint: t('compress-video-email-detail') },
    { value: 'size', label: t('compress-video-size'), hint: t('compress-video-size-detail') },
    { value: 'lighter', label: t('compress-video-lighter'), hint: t('compress-video-lighter-detail') },
  ]

  return (
    <Page back titleKey="tool-compress-video-name" descriptionKey="tool-compress-video-description">
      <ToolLayout>
        <Panel title={t('file-title')} badge={tool.files.length}>
          <FileList
            files={tool.files}
            empty={t('files-empty-video')}
            addLabel={t('add-videos')}
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel title={t('compress-video-preset')}>
          <RadioCards<VideoPreset>
            label={t('compress-video-preset')}
            value={preset}
            options={presets}
            onChange={setPreset}
            columns={2}
          />
          {preset === 'size' ? (
            <TextField
              id="compress-video-size"
              label={t('compress-video-size-label')}
              value={sizeMb}
              onChange={setSizeMb}
              inputMode="numeric"
              disabled={tool.running}
            />
          ) : null}
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={tool.files.length === 0 || tool.running || (preset === 'size' && !sizeValid)}
            onClick={() => {
              void tool.start(options)
            }}
          >
            <Film className="size-4" aria-hidden />
            {t('compress-video-action')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
