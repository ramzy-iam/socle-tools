import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const media = {
  dark: { matches: false, listeners: new Set<EventListener>() },
  reduced: { matches: false, listeners: new Set<EventListener>() },
}

function stateFor(query: string): { matches: boolean; listeners: Set<EventListener> } {
  if (query.includes('prefers-reduced-motion')) {
    return media.reduced
  }
  if (query.includes('prefers-color-scheme: dark')) {
    return media.dark
  }
  return { matches: false, listeners: new Set<EventListener>() }
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string): MediaQueryList => ({
    get matches() {
      return stateFor(query).matches
    },
    media: query,
    onchange: null,
    addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      stateFor(query).listeners.add(listener as EventListener)
    },
    removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      stateFor(query).listeners.delete(listener as EventListener)
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
})

window.scrollTo = () => {}
Element.prototype.scrollIntoView = () => {}

// axe-core probes canvas support; jsdom logs a warning for it, so answer quietly.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext

globalThis.ResizeObserver = ResizeObserverStub

export function setSystemTheme(dark: boolean): void {
  media.dark.matches = dark
  const event = { matches: dark } as MediaQueryListEvent
  media.dark.listeners.forEach((listener) => {
    listener(event)
  })
}

export function setReducedMotion(reduced: boolean): void {
  media.reduced.matches = reduced
  const event = { matches: reduced } as MediaQueryListEvent
  media.reduced.listeners.forEach((listener) => {
    listener(event)
  })
}

afterEach(() => {
  cleanup()
  media.dark.matches = false
  media.reduced.matches = false
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('lang')
  document.documentElement.removeAttribute('dir')
})
