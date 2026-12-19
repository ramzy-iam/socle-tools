import { api } from './api/api'
import { useDroppedFilesStore } from './stores/dropped-files'

/** Classifies the paths the user dropped or chose; a failure stays in the store as its code. */
export async function classifyDroppedFiles(paths: string[]): Promise<void> {
  const store = useDroppedFilesStore.getState()
  try {
    store.setFiles(await api.classify_files(paths))
  } catch (rejection) {
    store.setError(typeof rejection === 'string' ? rejection : 'classify-failed')
  }
}
