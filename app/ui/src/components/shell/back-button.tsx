import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFluent } from '@/lib/i18n/context'
import { useGoBack } from './use-go-back'

export function BackButton() {
  const { t } = useFluent()
  const { origin, goBack } = useGoBack()

  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ms-1.5 self-start px-2 text-muted-foreground hover:text-foreground"
      aria-label={t('back-to', { destination: t(origin.labelKey) })}
      onClick={goBack}
    >
      <ChevronLeft className="size-4" aria-hidden />
      {t(origin.labelKey)}
    </Button>
  )
}
