import { create } from 'zustand'

// Decided once per run, after the settings are read: the first launch goes to the welcome instead.
type SplashPhase = 'pending' | 'playing' | 'done'

interface SplashState {
  phase: SplashPhase
  begin(welcomeSeen: boolean): void
  finish(): void
}

export const useSplashStore = create<SplashState>((set, get) => ({
  phase: 'pending',
  begin(welcomeSeen) {
    if (get().phase !== 'pending') {
      return
    }
    set({ phase: welcomeSeen ? 'playing' : 'done' })
  },
  finish() {
    set({ phase: 'done' })
  },
}))
