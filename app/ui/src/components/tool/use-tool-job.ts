import { useCallback, useEffect, useState } from 'react'
import { api, type ClassifiedFile, type FileKind, type Job } from '@/lib/api/api'
import { loadJobs } from '@/lib/api/bridge'
import { findTool } from '@/lib/catalog'
import { dropOutcome, useDroppedFilesStore } from '@/lib/stores/dropped-files'
import { useJobsStore } from '@/lib/stores/jobs'
import { toToolFile, type ToolFile } from './file-meta'

const ACCEPT_EVERYTHING = (): boolean => true

// The engine's list_jobs carries no options, so the format chosen here is kept on the
// job the queue shows; only the tools that write in a chosen format put it in the title.
function withFormat(job: Job, options: Record<string, unknown>): Job {
  return typeof options.format === 'string' ? { ...job, format: options.format } : job
}

function mergeFiles(current: ToolFile[], incoming: ClassifiedFile[], single: boolean): ToolFile[] {
  const next = single ? [] : [...current]
  for (const file of incoming) {
    if (!next.some((entry) => entry.path === file.path)) {
      next.push(toToolFile(file))
    }
  }
  return single ? next.slice(0, 1) : next
}

/**
 * The files of a tool job. A file the tool cannot work on yet stays in the list, so the screen can
 * say why, and `supported` holds the ones the job will run on.
 */
export function useToolJob(
  toolId: string,
  kinds: readonly FileKind[],
  isSupported: (file: ToolFile) => boolean = ACCEPT_EVERYTHING,
) {
  const [files, setFiles] = useState<ToolFile[]>([])
  const [jobId, setJobId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [outputFolder, setOutputFolder] = useState<string | null>(null)
  const entry = findTool(toolId)
  const single = entry !== undefined && 'single' in entry.tool && entry.tool.single === true
  const droppedFiles = useDroppedFilesStore((state) => state.files)
  const droppedToolId = useDroppedFilesStore((state) => state.toolId)
  const droppedDelivered = useDroppedFilesStore((state) => state.delivered)

  const job = useJobsStore(
    useCallback(
      (state: { jobs: Job[] }) => (jobId ? (state.jobs.find((entry) => entry.id === jobId) ?? null) : null),
      [jobId],
    ),
  )

  const addFiles = useCallback(async () => {
    const classified = await api.classify_files(await api.pick_files())
    const accepted = classified.filter((file) => kinds.includes(file.kind))
    setFiles((current) => mergeFiles(current, accepted, single))
  }, [kinds, single])

  useEffect(() => {
    if (!entry || droppedToolId !== toolId || droppedDelivered || droppedFiles.length === 0) {
      return
    }
    // The files wait in the store shared with the shell; taking them once is the
    // sync from that external store this effect exists for.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- external store sync
    setFiles((current) => mergeFiles(current, dropOutcome(entry.tool, droppedFiles).added, single))
    useDroppedFilesStore.getState().markDelivered()
  }, [droppedDelivered, droppedFiles, droppedToolId, entry, single, toolId])

  const removeFile = useCallback((path: string) => {
    setFiles((current) => current.filter((file) => file.path !== path))
  }, [])

  const moveFile = useCallback((from: number, to: number) => {
    setFiles((current) => {
      if (from < 0 || to < 0 || from >= current.length || to >= current.length) {
        return current
      }
      const next = [...current]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }, [])

  const supported = files.filter(isSupported)

  const start = useCallback(
    async (options: Record<string, unknown>) => {
      if (supported.length === 0) {
        return
      }
      setSubmitting(true)
      try {
        const started = await api.start_job({
          toolId,
          files: supported.map((file) => file.path),
          options,
          outputFolder,
        })
        useJobsStore.getState().addJob(withFormat(started, options))
        setJobId(started.id)
        setFiles([])
      } finally {
        setSubmitting(false)
      }
    },
    [outputFolder, supported, toolId],
  )

  const dismiss = useCallback(() => {
    setJobId(null)
  }, [])

  const cancel = useCallback(async () => {
    if (!jobId) {
      return
    }
    await api.cancel_job(jobId)
    await loadJobs()
  }, [jobId])

  return {
    files,
    supported,
    job,
    submitting,
    outputFolder,
    chooseOutputFolder: setOutputFolder,
    addFiles,
    removeFile,
    moveFile,
    start,
    cancel,
    dismiss,
  }
}
