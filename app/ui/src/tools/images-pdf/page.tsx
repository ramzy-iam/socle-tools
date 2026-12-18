import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { Segmented } from '@/components/ui/segmented'
import { FieldGroup, TextField } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import type { ImagesToPdfOptions, PageSize } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

const PAGE_SIZES: readonly PageSize[] = ['a4', 'letter', 'fit']

export function ImagesPdfPage() {
  const { t } = useFluent()
  const tool = useToolJob('images-pdf', ['image'])
  const [pageSize, setPageSize] = useState<PageSize>('a4')
  const [margin, setMargin] = useState('10')

  const marginValue = Number(margin)
  const marginValid = /^\d+$/.test(margin.trim()) && marginValue <= 50
  const marginError = pageSize !== 'fit' && !marginValid ? t('field-error-margin') : null
  const options: ImagesToPdfOptions =
    pageSize === 'fit' ? { page_size: pageSize } : { page_size: pageSize, margin_mm: marginValue }

  return (
    <Page back titleKey="tool-images-pdf-name" descriptionKey="tool-images-pdf-description">
      <ToolLayout>
        <Panel title={t('files-title')} badge={tool.files.length}>
          <FileList
            files={tool.files}
            empty={t('files-empty-image')}
            addLabel={t('add-images')}
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            onMove={tool.moveFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel>
          <FieldGroup title={t('page-size')}>
            <Segmented<PageSize>
              label={t('page-size')}
              value={pageSize}
              options={PAGE_SIZES.map((option) => ({ value: option, label: t(`page-size-${option}`) }))}
              onChange={setPageSize}
            />
          </FieldGroup>
          {pageSize !== 'fit' ? (
            <TextField
              id="images-pdf-margin"
              label={t('margins')}
              value={margin}
              onChange={setMargin}
              error={marginError}
              suffix={t('unit-mm')}
              inputMode="numeric"
              disabled={tool.running}
            />
          ) : null}
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={tool.files.length === 0 || tool.running || Boolean(marginError)}
            onClick={() => {
              void tool.start(options)
            }}
          >
            {tool.files.length > 0
              ? t('images-pdf-cta', { count: tool.files.length })
              : t('images-pdf-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
