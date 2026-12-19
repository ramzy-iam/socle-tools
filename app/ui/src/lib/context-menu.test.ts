import { describe, expect, it } from 'vitest'
import { blockBrowserMenu } from './context-menu'

function rightClick(target: HTMLElement): boolean {
  document.body.append(target)
  const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  target.addEventListener('contextmenu', blockBrowserMenu)
  target.dispatchEvent(event)
  target.remove()
  return event.defaultPrevented
}

describe('the browser right-click menu stays out of the built app', () => {
  it('blocks it on the interface and keeps it in text fields for copy and paste', () => {
    expect(rightClick(document.createElement('div'))).toBe(true)
    expect(rightClick(document.createElement('input'))).toBe(false)
    expect(rightClick(document.createElement('textarea'))).toBe(false)
  })
})
