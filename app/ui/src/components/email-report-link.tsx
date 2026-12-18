import { cn } from '@/lib/cn'
import { useFluent } from '@/lib/i18n/context'
import { openEmailReport } from '@/lib/report'

/** "No GitHub account? Send by email", under each "Report a problem" (FEED-05). */
export function EmailReportLink({ error, className }: { error?: string; className?: string }) {
  const { t } = useFluent()
  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      {t('report-email-prompt')}{' '}
      <button
        type="button"
        className="rounded-sm underline underline-offset-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={() => {
          void openEmailReport(t, error)
        }}
      >
        {t('report-email-link')}
      </button>
    </p>
  )
}
