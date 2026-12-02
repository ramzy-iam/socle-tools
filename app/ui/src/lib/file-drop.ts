import { useEffect, useState } from 'react'

export function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false
}

// The webview's drop event carries file names only; the native window event of
// FND-06 supplies real paths, which is what `classify_files` expects.
export function pathsFromTransfer(transfer: DataTransfer | null): string[] {
  if (!transfer) {
    return []
  }
  return Array.from(transfer.files, (file) => {
    const withPath = file as File & { path?: string }
    return withPath.path ?? file.name
  })
}

export function useFileDragActive(): boolean {
  const [active, setActive] = useState(false)

  useEffect(() => {
    let depth = 0

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return
      }
      depth += 1
      setActive(true)
    }
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return
      }
      depth = Math.max(0, depth - 1)
      if (depth === 0) {
        setActive(false)
      }
    }
    const reset = () => {
      depth = 0
      setActive(false)
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', reset)
    window.addEventListener('dragend', reset)
    return () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', reset)
      window.removeEventListener('dragend', reset)
    }
  }, [])

  return active
}

export function fileName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] ?? path
}
