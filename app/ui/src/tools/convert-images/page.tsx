import { useState } from 'react'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { Segmented } from '@/components/ui/segmented'
import { Slider, Switch } from '@/components/tool/controls'
import { useToolJob } from '@/components/tool/use-tool-job'
import { useFluent } from '@/lib/i18n/context'

type Format = 'jpg' | 'png' | 'webp' | 'avif' | 'tiff' | 'bmp'

const FORMATS: Format[] = ['jpg', 'png', 'webp', 'avif', 'tiff', 'bmp']
const LOSSY_FORMATS: Format[] = ['jpg', 'avif']

// HEIC and AVIF input are refused by the engine for now; the file stays in the list, flagged.
const SUPPORTED_INPUT_FORMATS: ReadonlySet<string> = new Set(['jpeg', 'png', 'webp', 'tiff', 'bmp'])

function isSupportedInput(format: string | null): boolean {
  return format !== null && SUPPORTED_INPUT_FORMATS.has(format)
}

export function ConvertImagesPage() {
  const { t } = useFluent()
  const tool = useToolJob('convert-images', ['image'], (file) => isSupportedInput(file.format))
  const [format, setFormat] = useState<Format>('jpg')
  const [quality, setQuality] = useState(85)
  const [keepMetadata, setKeepMetadata] = useState(false)
  const [background, setBackground] = useState('#ffffff')

  const lossy = LOSSY_FORMATS.includes(format)
  const supported = tool.supported.length

  return (
    <Page titleKey="tool-convert-images-name" descriptionKey="tool-convert-images-description">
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
        <Panel title={t('convert-to')}>
          <Segmented<Format>
            label={t('convert-to')}
            value={format}
            options={FORMATS.map((value) => ({ value, label: t(`format-${value}`) }))}
            onChange={setFormat}
          />
          {lossy ? (
            <Slider
              id="convert-quality"
              label={t('quality')}
              value={quality}
              min={40}
              max={100}
              onChange={setQuality}
              disabled={tool.running}
            />
          ) : format === 'webp' ? (
            <span className="text-sm text-muted-foreground">{t('quality-webp-lossless')}</span>
          ) : null}
          {format === 'jpg' ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="convert-background" className="text-[13px] font-medium">
                {t('background')}
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="convert-background"
                  type="color"
                  value={background}
                  disabled={tool.running}
                  onChange={(event) => {
                    setBackground(event.target.value)
                  }}
                  className="size-8 cursor-pointer rounded-sm border border-input bg-surface p-0.5"
                />
                <span className="font-mono text-sm text-muted-foreground">{background}</span>
              </div>
              <span className="text-sm text-muted-foreground">{t('background-hint')}</span>
            </div>
          ) : null}
          <Switch
            label={t('keep-metadata')}
            hint={t('keep-metadata-hint')}
            checked={keepMetadata}
            onChange={setKeepMetadata}
            disabled={tool.running}
          />
          <OutputRow />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} />
          <Button
            className="w-full"
            disabled={supported === 0 || tool.running}
            onClick={() => {
              void tool.start({
                format,
                quality,
                background,
                keep_metadata: keepMetadata,
              })
            }}
          >
            {supported > 0 ? t('convert-cta', { count: supported }) : t('convert-cta-plain')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
