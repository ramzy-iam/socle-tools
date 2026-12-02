import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { Segmented } from '@/components/ui/segmented'
import { Switch, TextField } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import { useFluent } from '@/lib/i18n/context'

type Mode = 'longest' | 'width' | 'height' | 'percent'

const MODES: Mode[] = ['longest', 'width', 'height', 'percent']

const ENGINE_MODES: Record<Mode, string> = {
  longest: 'longest-side',
  width: 'width',
  height: 'height',
  percent: 'percentage',
}

const MAX_PIXELS_PER_SIDE = 30_000
const MAX_PERCENT = 1000

// The engine cannot resize HEIC or AVIF yet; those files stay in the list, flagged.
const SUPPORTED_INPUT_FORMATS: ReadonlySet<string> = new Set(['jpeg', 'png', 'webp', 'tiff', 'bmp'])

function isSupportedInput(format: string | null): boolean {
  return format !== null && SUPPORTED_INPUT_FORMATS.has(format)
}

export function ResizeImagesPage() {
  const { t } = useFluent()
  const tool = useToolJob('resize-images', ['image'], (file) => isSupportedInput(file.format))
  const [mode, setMode] = useState<Mode>('longest')
  const [value, setValue] = useState('1920')
  const [doNotEnlarge, setDoNotEnlarge] = useState(true)

  const amount = Number(value)
  const valid =
    value.trim() !== '' &&
    Number.isFinite(amount) &&
    Number.isInteger(amount) &&
    amount > 0 &&
    amount <= (mode === 'percent' ? MAX_PERCENT : MAX_PIXELS_PER_SIDE)
  const supported = tool.supported.length
  const error = valid ? null : mode === 'percent' ? t('field-error-percent') : t('field-error-size')

  function changeMode(next: Mode): void {
    setMode(next)
    setValue(next === 'percent' ? '50' : '1920')
  }

  return (
    <Page titleKey="tool-resize-images-name" descriptionKey="tool-resize-images-description">
      <ToolLayout>
        <Panel title={t('files-title')} badge={tool.files.length}>
          <FileList
            files={tool.files}
            empty={t('files-empty-image')}
            addLabel={t('add-images')}
            unsupportedMessage={(file) =>
              isSupportedInput(file.format) ? null : t('file-unsupported-yet')
            }
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel title={t('resize-by')}>
          <Segmented<Mode>
            label={t('resize-by')}
            value={mode}
            options={MODES.map((option) => ({ value: option, label: t(`resize-${option}`) }))}
            onChange={changeMode}
          />
          <TextField
            id="resize-value"
            label={t(`resize-${mode}`)}
            value={value}
            onChange={setValue}
            error={error}
            suffix={mode === 'percent' ? t('unit-percent') : t('unit-px')}
            inputMode="numeric"
            disabled={tool.running}
          />
          <Switch
            label={t('do-not-enlarge')}
            hint={t('do-not-enlarge-hint')}
            checked={doNotEnlarge}
            onChange={setDoNotEnlarge}
            disabled={tool.running}
          />
          <OutputRow />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} />
          <Button
            className="w-full"
            disabled={supported === 0 || tool.running || Boolean(error)}
            onClick={() => {
              void tool.start({
                mode: ENGINE_MODES[mode],
                value: amount,
                do_not_enlarge: doNotEnlarge,
                format: null,
                quality: 85,
              })
            }}
          >
            {supported > 0 ? t('resize-cta', { count: supported }) : t('resize-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
