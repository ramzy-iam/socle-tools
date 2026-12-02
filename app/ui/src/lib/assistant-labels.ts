const SHORT_NAME_KEYS: Record<string, string> = {
  'claude-desktop': 'assistants-short-name-claude-desktop',
  'vs-code': 'assistants-short-name-vs-code',
  cursor: 'assistants-short-name-cursor',
}

export function assistantNameKey(assistantId: string): string {
  return `assistants-name-${assistantId}`
}

export function assistantShortNameKey(assistantId: string): string {
  return SHORT_NAME_KEYS[assistantId] ?? assistantNameKey(assistantId)
}
