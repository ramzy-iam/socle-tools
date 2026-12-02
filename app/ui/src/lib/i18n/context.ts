import { createContext, useContext } from 'react'
import type { Translator } from './messages'

export const LocaleContext = createContext<Translator | null>(null)

export function useFluent(): Translator {
  const translator = useContext(LocaleContext)
  if (!translator) {
    throw new Error('useFluent must be used inside LocaleProvider')
  }
  return translator
}
