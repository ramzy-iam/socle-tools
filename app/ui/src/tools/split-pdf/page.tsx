import { useEffect, useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { Segmented } from '@/components/ui/segmented'
import { TextField } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import { api } from '@/lib/api/api'
import type { SplitOptions } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'
import { parsePageRange } from './page-range'

type Mode = 'every' | 'pages'

const MODES: Mode[] = ['every', 'pages']

export function SplitPdfPage() {
  const { t } = useFluent()
  const tool = useToolJob('split-pdf', ['pdf'])
  const [mode, setMode] = useState<Mode>('every')
  const [range, setRange] = useState('')
  const [counted, setCounted] = useState<{ path: string; pages: number } | null>(null)

  const path = tool.files[0]?.path ?? null
  const knownPages = tool.files[0]?.pages ?? null

  // A file can arrive by drop, where classify_files carries no page count: ask for it here,
  // once per file, so the range check has the real page count before the job starts.
  useEffect(() => {
    if (path === null || knownPages !== null) {
      return
    }
    let ignore = false
    api.count_pdf_pages(path).then(
      (pages) => {
        if (!ignore) {
          setCounted({ path, pages })
        }
      },
      () => {
        // A damaged or protected PDF still reaches the job, which reports the real error;
        // the field then checks the format only.
      },
    )
    return () => {
      ignore = true
    }
  }, [path, knownPages])

  const pageCount = knownPages ?? (counted?.path === path ? counted.pages : null)
  const parsed = parsePageRange(range, pageCount ?? Number.MAX_SAFE_INTEGER)
  const rangeError = parsed.error
    ? parsed.error.kind === 'missing' && pageCount !== null
      ? t('pages-error-missing', { pages: pageCount, page: parsed.error.page })
      : t('pages-error-format')
    : null
  const blocked = tool.files.length === 0 || tool.running || (mode === 'pages' && parsed.error !== null)
  const options: SplitOptions =
    mode === 'every' ? { mode: 'every-page' } : { mode: 'pages', pages: parsed.pages }

  return (
    <Page back titleKey="tool-split-pdf-name" descriptionKey="tool-split-pdf-description">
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
        <Panel title={t('split-mode')}>
          <Segmented<Mode>
            label={t('split-mode')}
            value={mode}
            options={MODES.map((option) => ({ value: option, label: t(`split-${option}`) }))}
            onChange={setMode}
          />
          {mode === 'pages' ? (
            <TextField
              id="split-pages"
              label={t('pages-to-extract')}
              value={range}
              onChange={setRange}
              hint={t('pages-hint')}
              error={rangeError}
              disabled={tool.running}
            />
          ) : null}
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={blocked}
            onClick={() => {
              void tool.start(options)
            }}
          >
            {t(mode === 'every' ? 'split-cta-every' : 'split-cta-pages')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
