import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { Switch } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import type { MergeOptions } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

export function MergePdfPage() {
  const { t } = useFluent()
  const tool = useToolJob('merge-pdf', ['pdf'])
  const [bookmarks, setBookmarks] = useState(true)
  const options: MergeOptions = { bookmarks }

  return (
    <Page back titleKey="tool-merge-pdf-name" descriptionKey="tool-merge-pdf-description">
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
            onMove={tool.moveFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel title={t('merge-options')}>
          <Switch
            label={t('merge-bookmarks')}
            checked={bookmarks}
            onChange={setBookmarks}
            disabled={tool.running}
          />
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={tool.files.length < 2 || tool.running}
            onClick={() => {
              void tool.start(options)
            }}
          >
            {tool.files.length > 1 ? t('merge-cta', { count: tool.files.length }) : t('merge-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
