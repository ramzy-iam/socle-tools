/**
 * The webview's own right-click menu (Reload, Back, Inspect) is a browser's, not the app's.
 * Text fields keep it, for cut, copy and paste.
 */
export function blockBrowserMenu(event: MouseEvent): void {
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, [contenteditable="true"]')) {
    return
  }
  event.preventDefault()
}
