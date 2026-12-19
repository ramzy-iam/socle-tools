import { Link } from '@tanstack/react-router'
import type { CategoryDefinition, CatalogTool } from '@/lib/catalog'
import { useFluent } from '@/lib/i18n/context'

interface ToolCardProps {
  category: CategoryDefinition
  tool: CatalogTool
  variant?: 'grid' | 'row'
  onSelect?: () => void
}

export function ToolCard({ category, tool, variant = 'grid', onSelect }: ToolCardProps) {
  const { t } = useFluent()
  const Icon = tool.icon

  return (
    <Link
      to="/tools/$categoryId/$toolId"
      params={{ categoryId: category.id, toolId: tool.id }}
      onClick={onSelect}
      data-layout={variant}
      className={
        variant === 'row'
          ? 'flex min-w-0 items-center gap-3 border-t border-border bg-surface p-3 text-start transition-colors duration-150 first:border-t-0 hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
          : 'flex min-w-0 items-center gap-3 rounded-lg bg-surface p-3.5 text-start shadow-[0_0_0_1px_var(--border)] transition-shadow duration-200 hover:shadow-[0_0_0_1px_var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'
      }
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <b className="block truncate font-semibold">{t(tool.nameKey)}</b>
        <span className="block truncate text-sm text-muted-foreground">{t(tool.descriptionKey)}</span>
      </span>
    </Link>
  )
}
