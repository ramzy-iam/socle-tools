import { create } from 'zustand'

// Plays once per run, after the settings are read, the first launch included: the welcome follows it.
type SplashPhase = 'pending' | 'playing' | 'done'

interface SplashState {
  phase: SplashPhase
  begin(): void
  finish(): void
}

export const useSplashStore = create<SplashState>((set, get) => ({
  phase: 'pending',
  begin() {
    if (get().phase !== 'pending') {
      return
    }
    set({ phase: 'playing' })
  },
  finish() {
    set({ phase: 'done' })
  },
}))
