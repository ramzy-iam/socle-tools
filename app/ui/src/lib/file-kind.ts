import type { FileKind } from './api/api'

// A job item only carries its path; the engine's precise format is not part of a job,
// so the queue reads the extension. The mock shares this map for its sample files.
const KIND_BY_EXTENSION: Record<string, FileKind> = {
  pdf: 'pdf',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  heic: 'image',
  webp: 'image',
  avif: 'image',
  tif: 'image',
  tiff: 'image',
  bmp: 'image',
  gif: 'image',
  mp4: 'video',
  mov: 'video',
  mkv: 'video',
  avi: 'video',
  webm: 'video',
  mp3: 'audio',
  wav: 'audio',
  flac: 'audio',
  aac: 'audio',
  m4a: 'audio',
  ogg: 'audio',
}

export function kindOfPath(path: string): FileKind {
  const match = /\.[^.\\/]+$/.exec(path)
  const extension = match ? match[0].slice(1).toLowerCase() : ''
  return KIND_BY_EXTENSION[extension] ?? 'other'
}
