import { create } from 'zustand'
import type { ClassifiedFile } from '../api/api'
import { toolAccepts, type CatalogTool } from '../catalog'

interface DroppedFilesState {
  files: ClassifiedFile[]
  toolId: string | null
  /** The code `classify_files` rejected with. */
  error: string | null
  /** True once a tool screen has taken the files, so a remount does not add them again. */
  delivered: boolean
  /** A file drag is over the window; drives the Home highlight. */
  dragging: boolean
  setFiles(files: ClassifiedFile[]): void
  setError(code: string): void
  assignToTool(toolId: string): void
  markDelivered(): void
  setDragging(dragging: boolean): void
  clear(): void
}

// Files dropped on Home wait here until they are opened in a tool; files dropped
// on a tool screen are assigned to it directly (START-04).
export const useDroppedFilesStore = create<DroppedFilesState>((set) => ({
  files: [],
  toolId: null,
  error: null,
  delivered: false,
  dragging: false,
  setFiles(files) {
    set({ files, error: null, toolId: null, delivered: false })
  },
  setError(code) {
    set({ files: [], error: code, toolId: null, delivered: false })
  },
  assignToTool(toolId) {
    set({ toolId, delivered: false })
  },
  markDelivered() {
    set({ delivered: true })
  },
  setDragging(dragging) {
    set({ dragging })
  },
  clear() {
    set({ files: [], toolId: null, error: null, delivered: false, dragging: false })
  },
}))

/** Which dropped files a tool takes: those of a kind it accepts, only the first for a one-file tool. */
export function dropOutcome(
  tool: CatalogTool,
  files: ClassifiedFile[],
): { added: ClassifiedFile[]; skipped: ClassifiedFile[] } {
  const accepted = files.filter((file) => toolAccepts(tool, file.kind))
  const added = 'single' in tool && tool.single ? accepted.slice(0, 1) : accepted
  return { added, skipped: files.filter((file) => !added.includes(file)) }
}
