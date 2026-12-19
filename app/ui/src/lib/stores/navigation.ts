import { create } from 'zustand'

export interface ScreenRef {
  href: string
  labelKey: string
}

export const HOME_SCREEN: ScreenRef = { href: '/', labelKey: 'nav-home' }

const TOOL_PATH = /^\/tools\/[^/]+\/[^/]+\/?$/
// Home, All tools and a category page are the pages a tool is opened from.
const ORIGIN_PATH = /^(\/|\/tools\/?|\/tools\/[^/]+\/?)$/

function pathOf(href: string): string {
  return href.split(/[?#]/)[0]
}

interface NavigationState {
  current: ScreenRef | null
  /** Where Back leads from the tool screen now open. */
  toolOrigin: ScreenRef
  fromPalette: boolean
  visit(screen: ScreenRef): void
  /** The next screen is reached from the command palette, which counts as Home. */
  openedFromPalette(): void
  reset(): void
}

export const useNavigationStore = create<NavigationState>((set, get) => ({
  current: null,
  toolOrigin: HOME_SCREEN,
  fromPalette: false,
  visit(screen) {
    const { current, fromPalette, toolOrigin } = get()
    if (current?.href === screen.href) {
      set({ fromPalette: false })
      return
    }
    const opensFromPage = current !== null && !fromPalette && ORIGIN_PATH.test(pathOf(current.href))
    const origin = opensFromPage ? current : HOME_SCREEN
    set({
      current: screen,
      fromPalette: false,
      toolOrigin: TOOL_PATH.test(pathOf(screen.href)) ? origin : toolOrigin,
    })
  },
  openedFromPalette() {
    set({ fromPalette: true })
  },
  reset() {
    set({ current: null, toolOrigin: HOME_SCREEN, fromPalette: false })
  },
}))
