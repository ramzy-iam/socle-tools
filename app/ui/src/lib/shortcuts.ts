export function shortcutModifier(): string {
  const platform = navigator.platform || navigator.userAgent
  return /Mac|iPhone|iPad/.test(platform) ? '⌘' : 'Ctrl'
}
