import { create } from 'zustand'

export interface ScreenRef {
  href: string
  labelKey: string
}

export const HOME_SCREEN: ScreenRef = { href: '/', labelKey: 'nav-home' }

interface NavigationState {
  current: ScreenRef | null
  trail: ScreenRef[]
  pendingBack: boolean
  visit(screen: ScreenRef): void
  back(): ScreenRef | null
  reset(): void
}

const TRAIL_LIMIT = 20

export const useNavigationStore = create<NavigationState>((set, get) => ({
  current: null,
  trail: [],
  pendingBack: false,
  visit(screen) {
    const { current, trail, pendingBack } = get()
    if (current?.href === screen.href) {
      return
    }
    if (pendingBack) {
      // Coming back from the Back button: the screen we leave is not pushed again,
      // so Back keeps going further back instead of toggling between two screens.
      set({ current: screen, pendingBack: false })
      return
    }
    set({ current: screen, trail: current ? [...trail, current].slice(-TRAIL_LIMIT) : trail })
  },
  back() {
    const trail = [...get().trail]
    const previous = trail.pop() ?? null
    set({ trail, pendingBack: true })
    return previous
  },
  reset() {
    set({ current: null, trail: [], pendingBack: false })
  },
}))
