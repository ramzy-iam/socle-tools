import type { AssistantPermissions } from '@/lib/api/api'

const LABELLED_KINDS = ['process-files', 'download']

export function permissionKey(kind: string, part: 'title' | 'description'): string {
  return LABELLED_KINDS.includes(kind)
    ? `assistants-permission-${kind}-${part}`
    : `assistants-permission-other-${part}`
}

export type AccessMode = 'full' | 'ask' | 'all-ask' | 'custom'

export function accessMode(permissions: AssistantPermissions, kinds: string[]): AccessMode {
  const asking = kinds.filter((kind) => !permissions[kind])
  if (kinds.length > 0 && asking.length === 0) {
    return 'full'
  }
  if (kinds.length > 0 && asking.length === kinds.length) {
    return 'all-ask'
  }
  if (kinds.every((kind) => kind === 'process-files' || !permissions[kind])) {
    return 'ask'
  }
  return 'custom'
}

export function accessSummaryKey(permissions: AssistantPermissions, kinds: string[]): string {
  switch (accessMode(permissions, kinds)) {
    case 'full':
      return 'assistants-access-full'
    case 'ask':
      return 'assistants-access-ask-download'
    case 'all-ask':
      return 'assistants-access-ask-every'
    default:
      return 'assistants-access-custom'
  }
}
