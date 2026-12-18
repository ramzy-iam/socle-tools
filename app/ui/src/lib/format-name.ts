// The engine names formats with its own kinds (`jpeg`); the interface shows file extensions.
const FORMAT_NAME_KEYS: Record<string, string> = {
  pdf: 'format-pdf',
  jpg: 'format-jpg',
  jpeg: 'format-jpg',
  png: 'format-png',
  webp: 'format-webp',
  heic: 'format-heic',
  avif: 'format-avif',
  gif: 'format-gif',
  tiff: 'format-tiff',
  bmp: 'format-bmp',
  mp4: 'format-mp4',
  mov: 'format-mov',
  mkv: 'format-mkv',
  avi: 'format-avi',
  webm: 'format-webm',
  mp3: 'format-mp3',
  m4a: 'format-m4a',
  wav: 'format-wav',
  flac: 'format-flac',
  aac: 'format-aac',
  ogg: 'format-ogg',
}

type Translate = (id: string) => string

/** The short name of a detected format, such as "JPG"; an unknown one keeps its raw name. */
export function formatName(format: string, translate: Translate): string {
  const key = FORMAT_NAME_KEYS[format]
  return key ? translate(key) : format.toUpperCase()
}
