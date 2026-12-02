import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFluent } from '@/lib/i18n/context'
import { HOME_SCREEN, useNavigationStore } from '@/lib/stores/navigation'
import { useRouter } from '@tanstack/react-router'

export function BackButton() {
  const { t } = useFluent()
  const router = useRouter()
  const previous = useNavigationStore((state) => state.trail.at(-1))
  const goBack = useNavigationStore((state) => state.back)
  const destination = previous ?? HOME_SCREEN

  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ms-1.5 self-start px-2 text-muted-foreground hover:text-foreground"
      aria-label={t('back-to', { destination: t(destination.labelKey) })}
      onClick={() => {
        const target = goBack() ?? HOME_SCREEN
        router.history.push(target.href)
      }}
    >
      <ChevronLeft className="size-4" aria-hidden />
      {t(destination.labelKey)}
    </Button>
  )
}
