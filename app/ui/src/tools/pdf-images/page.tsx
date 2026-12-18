import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { Segmented } from '@/components/ui/segmented'
import { Slider, FieldGroup } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import type { PageImageFormat, PdfToImagesOptions } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

type Resolution = '72' | '150' | '300'

const FORMATS: PageImageFormat[] = ['png', 'jpg', 'webp']
const RESOLUTIONS: Resolution[] = ['72', '150', '300']

export function PdfImagesPage() {
  const { t } = useFluent()
  const tool = useToolJob('pdf-images', ['pdf'])
  const [format, setFormat] = useState<PageImageFormat>('png')
  const [resolution, setResolution] = useState<Resolution>('150')
  const [quality, setQuality] = useState(85)

  const pageCount = tool.files[0]?.pages ?? null
  const options: PdfToImagesOptions =
    format === 'jpg' ? { format, dpi: Number(resolution), quality } : { format, dpi: Number(resolution) }

  return (
    <Page back titleKey="tool-pdf-images-name" descriptionKey="tool-pdf-images-description">
      <ToolLayout>
        <Panel title={t('file-title')}>
          <FileList
            files={tool.files}
            empty={t('files-empty-pdf')}
            addLabel={t('add-pdf')}
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel>
          <FieldGroup title={t('pdf-images-format')}>
            <Segmented<PageImageFormat>
              label={t('pdf-images-format')}
              value={format}
              options={FORMATS.map((value) => ({ value, label: t(`format-${value}`) }))}
              onChange={setFormat}
            />
          </FieldGroup>
          <FieldGroup title={t('pdf-images-resolution')}>
            <Segmented<Resolution>
              label={t('pdf-images-resolution')}
              value={resolution}
              options={RESOLUTIONS.map((value) => ({ value, label: t(`dpi-${value}`) }))}
              onChange={setResolution}
            />
          </FieldGroup>
          {format === 'jpg' ? (
            <Slider
              id="pdf-images-quality"
              label={t('quality')}
              value={quality}
              min={40}
              max={100}
              onChange={setQuality}
              disabled={tool.running}
            />
          ) : null}
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={tool.files.length === 0 || tool.running}
            onClick={() => {
              void tool.start(options)
            }}
          >
            {pageCount ? t('pdf-images-cta', { count: pageCount }) : t('pdf-images-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
