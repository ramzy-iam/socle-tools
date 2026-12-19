import { useRouter } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useNavigationStore } from '@/lib/stores/navigation'

export function useGoBack() {
  const router = useRouter()
  const origin = useNavigationStore((state) => state.toolOrigin)
  const goBack = useCallback(() => {
    router.history.push(origin.href)
  }, [router, origin.href])

  return { origin, goBack }
}
