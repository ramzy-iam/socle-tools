import { Music } from 'lucide-react'
import { useState } from 'react'
import { FileList } from '@/components/tool/file-list'
import { JobStatus } from '@/components/tool/job-status'
import { OutputRow, Panel, ToolLayout } from '@/components/tool/tool-page'
import { useToolJob } from '@/components/tool/use-tool-job'
import type { ToolFile } from '@/components/tool/file-meta'
import { Page } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { optionDefaults, type AudioConvertOptions, type AudioTarget } from '@/lib/bindings'
import { useFluent } from '@/lib/i18n/context'

const FORMATS: AudioTarget[] = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a']

// A lossless target cannot put back sound that a lossy source already dropped: the note says so.
const LOSSLESS_TARGETS: ReadonlySet<AudioTarget> = new Set(['flac', 'wav'])
const LOSSY_FORMATS: ReadonlySet<string> = new Set(['mp3', 'aac', 'ogg', 'm4a'])

function isSameFormat(file: ToolFile, format: AudioTarget): boolean {
  return file.format === format
}

export function ConvertAudioPage() {
  const { t } = useFluent()
  const defaults = optionDefaults.AudioConvertOptions
  const [format, setFormat] = useState<AudioTarget>(defaults.format)
  const tool = useToolJob('convert-audio', ['audio'], (file) => !isSameFormat(file, format))
  const supported = tool.supported.length
  const losslessNote =
    LOSSLESS_TARGETS.has(format) &&
    tool.files.some((file) => file.format !== null && LOSSY_FORMATS.has(file.format))
  const options: AudioConvertOptions = { format }

  return (
    <Page back titleKey="tool-convert-audio-name" descriptionKey="tool-convert-audio-description">
      <ToolLayout>
        <Panel title={t('files-title')} badge={tool.files.length}>
          <FileList
            files={tool.files}
            empty={t('files-empty-audio')}
            addLabel={t('add-audio')}
            unsupportedMessage={(file) => (isSameFormat(file, format) ? t('file-same-format') : null)}
            onAdd={() => {
              void tool.addFiles()
            }}
            onRemove={tool.removeFile}
            addDisabled={tool.running}
          />
        </Panel>
        <Panel title={t('convert-audio-format')}>
          <Segmented<AudioTarget>
            label={t('convert-audio-format')}
            value={format}
            options={FORMATS.map((value) => ({ value, label: t(`format-${value}`) }))}
            onChange={setFormat}
          />
          {losslessNote ? (
            <p className="text-sm text-muted-foreground">{t('convert-audio-lossless-note')}</p>
          ) : null}
          <OutputRow outputFolder={tool.outputFolder} onChoose={tool.chooseOutputFolder} />
          <JobStatus job={tool.job} onCancel={() => void tool.cancel()} onDismiss={tool.dismiss} />
          <Button
            className="w-full"
            disabled={supported === 0 || tool.running}
            onClick={() => {
              void tool.start(options)
            }}
          >
            <Music className="size-4" aria-hidden />
            {t('convert-audio-action')}
          </Button>
        </Panel>
      </ToolLayout>
    </Page>
  )
}
