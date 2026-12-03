import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { RadioCards, type RadioCardOption } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import { useFluent } from '@/lib/i18n/context'

type Level = 'light' | 'recommended' | 'strong'

export function CompressPdfPage() {
  const { t } = useFluent()
  const tool = useToolJob('compress-pdf', ['pdf'])
  const [level, setLevel] = useState<Level>('recommended')

  const levels: RadioCardOption<Level>[] = [
    { value: 'light', label: t('level-light'), hint: t('pdf-level-light-hint') },
    { value: 'recommended', label: t('level-recommended'), hint: t('pdf-level-recommended-hint') },
    { value: 'strong', label: t('level-strong'), hint: t('pdf-level-strong-hint') },
  ]

  return (
    <Page titleKey="tool-compress-pdf-name" descriptionKey="tool-compress-pdf-description">
      <ToolLayout>
        <Panel title={t('files-title')} badge={tool.files.length}>
          <FileList
            files={tool.files}
            empty={t('files-empty-pdf')}
            addLabel={t('add-pdfs')}
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel title={t('compress-level')}>
          <RadioCards<Level>
            label={t('compress-level')}
            value={level}
            options={levels}
            onChange={setLevel}
            columns={1}
          />
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} />
          <Button
            className="w-full"
            disabled={tool.files.length === 0 || tool.running}
            onClick={() => {
              void tool.start({ level })
            }}
          >
            {tool.files.length > 0
              ? t('compress-pdf-cta', { count: tool.files.length })
              : t('compress-pdf-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
