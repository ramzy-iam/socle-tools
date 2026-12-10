import { Film } from 'lucide-react'
import { useState } from 'react'
import { RadioCards, type RadioCardOption } from '@/components/tool/controls'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { useToolJob } from '@/components/tool/use-tool-job'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import type { VideoCompressOptions, VideoPreset } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

export function CompressVideoPage() {
  const { t } = useFluent()
  const tool = useToolJob('compress-video', ['video'])
  const [preset, setPreset] = useState<VideoPreset>('discord')
  const options: VideoCompressOptions = { preset }

  const presets: RadioCardOption<VideoPreset>[] = [
    { value: 'whatsapp', label: t('compress-video-whatsapp'), hint: t('compress-video-whatsapp-detail') },
    { value: 'discord', label: t('compress-video-discord'), hint: t('compress-video-discord-detail') },
    { value: 'email', label: t('compress-video-email'), hint: t('compress-video-email-detail') },
    { value: 'smaller', label: t('compress-video-smaller'), hint: t('compress-video-smaller-detail') },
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
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} />
          <Button
            className="w-full"
            disabled={tool.files.length === 0 || tool.running}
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
