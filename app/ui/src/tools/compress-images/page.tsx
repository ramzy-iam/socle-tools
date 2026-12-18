import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { RadioCards, Switch, type RadioCardOption } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import type { CompressLevel, CompressOptions } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

// The engine compresses only JPEG and PNG; other pictures stay in the list, flagged.
const SUPPORTED_INPUT_FORMATS: ReadonlySet<string> = new Set(['jpeg', 'png'])

function isSupportedInput(format: string | null): boolean {
  return format !== null && SUPPORTED_INPUT_FORMATS.has(format)
}

export function CompressImagesPage() {
  const { t } = useFluent()
  const tool = useToolJob('compress-images', ['image'], (file) => isSupportedInput(file.format))
  const [level, setLevel] = useState<CompressLevel>('recommended')
  const [lossyPng, setLossyPng] = useState(false)
  const supported = tool.supported.length

  const levels: RadioCardOption<CompressLevel>[] = [
    { value: 'recommended', label: t('level-recommended'), hint: t('images-level-recommended-hint') },
    { value: 'strong', label: t('level-strong'), hint: t('images-level-strong-hint') },
  ]
  const options: CompressOptions = { level, lossy_png: lossyPng, keep_metadata: false }

  return (
    <Page back titleKey="tool-compress-images-name" descriptionKey="tool-compress-images-description">
      <ToolLayout>
        <Panel title={t('files-title')} badge={tool.files.length}>
          <FileList
            files={tool.files}
            empty={t('files-empty-image')}
            addLabel={t('add-images')}
            unsupportedMessage={(file) => (isSupportedInput(file.format) ? null : t('file-unsupported-yet'))}
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel title={t('compress-level')}>
          <RadioCards<CompressLevel>
            label={t('compress-level')}
            value={level}
            options={levels}
            onChange={setLevel}
            columns={2}
          />
          <Switch
            label={t('allow-lossy-png')}
            hint={t('allow-lossy-png-hint')}
            checked={lossyPng}
            onChange={setLossyPng}
            disabled={tool.running}
          />
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={supported === 0 || tool.running}
            onClick={() => {
              void tool.start(options)
            }}
          >
            {supported > 0 ? t('compress-images-cta', { count: supported }) : t('compress-images-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
