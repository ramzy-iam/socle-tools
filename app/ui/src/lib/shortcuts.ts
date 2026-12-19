export function isMac(): boolean {
  const platform = navigator.platform || navigator.userAgent
  return /Mac|iPhone|iPad/.test(platform)
}

export function shortcutModifier(): string {
  return isMac() ? '⌘' : 'Ctrl'
}
