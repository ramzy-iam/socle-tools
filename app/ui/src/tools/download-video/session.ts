import { create } from 'zustand'
import type { LinkAnalysis } from '@/lib/api/api'

/**
 * What the download screen shows, kept outside it: leaving the screen while a download runs and
 * coming back finds the same link, qualities and job instead of an empty field.
 */
interface DownloadSession {
  url: string
  analysis: LinkAnalysis | null
  selectedId: string | null
  outputFolder: string | null
  jobId: string | null
  update(changes: Partial<Omit<DownloadSession, 'update' | 'reset'>>): void
  reset(): void
}

const EMPTY = {
  url: '',
  analysis: null,
  selectedId: null,
  outputFolder: null,
  jobId: null,
} satisfies Partial<DownloadSession>

export const useDownloadSession = create<DownloadSession>((set) => ({
  ...EMPTY,
  update(changes) {
    set(changes)
  },
  reset() {
    set(EMPTY)
  },
}))
