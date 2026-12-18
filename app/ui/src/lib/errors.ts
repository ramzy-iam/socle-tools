import type { EngineError } from './api/api'

// Every code the engine can send has a translated message, in every locale.
// `errors.test.ts` fails when a code here has no message, or a message has no code.
export const ERROR_CODES = [
  'file-unreadable',
  'path-not-local',
  'file-not-regular',
  'operation-duplicate',
  'output-create-failed',
  'output-name-invalid',
  'path-not-allowed',
  'output-missing',
  'folder-unavailable',
  'page-not-opened',
  'pdf-encrypted',
  'file-damaged',
  'no-audio-track',
  'same-format',
  'video-too-long-for-preset',
  'image-format-unsupported',
  'image-too-large',
  'image-unreadable',
  'image-invalid-options',
  'image-encode-failed',
  'image-write-failed',
  'image-resize-failed',
  'not-smaller',
  'file-missing',
  'permission-denied',
  'disk-full',
  'unsupported-format',
  'network-error',
  'download-failed',
  'download-refused',
  'js-runtime-needed',
  'link-unsupported',
  'link-private',
  'component-download-failed',
  'component-damaged',
  'update-check-failed',
  'update-download-failed',
  'update-signature-invalid',
  'tool-missing',
  'job-failed',
  'operation-panicked',
  'cancelled',
  'settings-language-unknown',
  'settings-output-folder-invalid',
  'settings-newer-version',
  'settings-save-failed',
  'storage-not-removable',
  'storage-failed',
  'options-invalid',
  'file-kind-not-accepted',
  'unknown-tool',
  'job-no-files',
  'job-unknown',
  'job-not-finished',
  'nothing-to-retry',
  'too-many-paths',
  'classify-failed',
  'clipboard-unreadable',
  'test-wait-failed',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export function errorMessageKey(code: string): string {
  return isErrorCode(code) ? `error-${code}` : 'error-unknown'
}

// Failures the user cannot fix or explain from the message: a report helps us find them (JOB-05).
// A site that changed often shows as a failed download, so that one is reported too.
const UNEXPECTED_ERROR_CODES: readonly ErrorCode[] = [
  'job-failed',
  'operation-panicked',
  'tool-missing',
  'component-damaged',
  'download-failed',
]

export function isUnexpectedError(code: string): boolean {
  return !isErrorCode(code) || UNEXPECTED_ERROR_CODES.includes(code)
}

function isErrorCode(code: string): code is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(code)
}

export function errorArgs(error: EngineError, fallbackName?: string): Record<string, string> {
  const args = { ...error.args }
  if (fallbackName && !args.name) {
    args.name = fallbackName
  }
  return args
}
