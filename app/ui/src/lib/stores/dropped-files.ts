import { create } from 'zustand'
import type { ClassifiedFile } from '../api/api'

interface DroppedFilesState {
  files: ClassifiedFile[]
  toolId: string | null
  setFiles(files: ClassifiedFile[]): void
  assignToTool(toolId: string): void
  clear(): void
}

// Files dropped on Home wait here until they are opened in a tool; files dropped
// on a tool screen are assigned to it directly (START-04).
export const useDroppedFilesStore = create<DroppedFilesState>((set) => ({
  files: [],
  toolId: null,
  setFiles(files) {
    set({ files, toolId: null })
  },
  assignToTool(toolId) {
    set({ toolId })
  },
  clear() {
    set({ files: [], toolId: null })
  },
}))
