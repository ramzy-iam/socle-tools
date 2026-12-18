import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { useToolJob } from '@/components/tool/use-tool-job'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import type { MediaConvertOptions, VideoFormat } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

const FORMATS: VideoFormat[] = ['mp4', 'mov', 'mkv', 'webm', 'avi']

export function ConvertVideoPage() {
  const { t } = useFluent()
  const tool = useToolJob('convert-video', ['video'])
  const [format, setFormat] = useState<VideoFormat>('mp4')
  const options: MediaConvertOptions = { format }

  return (
    <Page back titleKey="tool-convert-video-name" descriptionKey="tool-convert-video-description">
      <ToolLayout>
        <Panel title={t('files-title')} badge={tool.files.length}>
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
        <Panel title={t('convert-to')}>
          <Segmented<VideoFormat>
            label={t('convert-to')}
            value={format}
            options={FORMATS.map((value) => ({ value, label: t(`format-${value}`) }))}
            onChange={setFormat}
          />
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={tool.files.length === 0 || tool.running}
            onClick={() => {
              void tool.start(options)
            }}
          >
            <ArrowLeftRight className="size-4" aria-hidden />
            {t('convert-video-action')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
