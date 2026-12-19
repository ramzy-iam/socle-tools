import type { ReactNode } from 'react'
import { BackButton } from '@/components/shell/back-button'
import { useFluent } from '@/lib/i18n/context'

interface PageProps {
  titleKey: string
  descriptionKey?: string
  back?: boolean
  actions?: ReactNode
  children?: ReactNode
}

export function Page({ titleKey, descriptionKey, back = false, actions, children }: PageProps) {
  const { t } = useFluent()

  return (
    <div className="flex max-w-[980px] flex-col gap-[22px] px-9 pt-7 pb-10">
      {back ? <BackButton /> : null}
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight">{t(titleKey)}</h1>
          {actions ? <div className="ms-auto flex items-center gap-2">{actions}</div> : null}
        </div>
        {descriptionKey ? (
          <p className="max-w-[60ch] text-base text-muted-foreground">{t(descriptionKey)}</p>
        ) : null}
      </header>
      {children}
    </div>
  )
}
