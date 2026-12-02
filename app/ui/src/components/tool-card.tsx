import { Link } from '@tanstack/react-router'
import type { CategoryDefinition, CatalogTool } from '@/lib/catalog'
import { useFluent } from '@/lib/i18n/context'

interface ToolCardProps {
  category: CategoryDefinition
  tool: CatalogTool
  onSelect?: () => void
}

export function ToolCard({ category, tool, onSelect }: ToolCardProps) {
  const { t } = useFluent()
  const Icon = tool.icon

  return (
    <Link
      to="/tools/$categoryId/$toolId"
      params={{ categoryId: category.id, toolId: tool.id }}
      onClick={onSelect}
      className="flex min-w-0 items-center gap-3 rounded-[14px] bg-surface p-3.5 text-start shadow-[0_0_0_1px_var(--border)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_var(--border-strong),var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <b className="block truncate font-semibold">{t(tool.nameKey)}</b>
        <span className="block truncate text-xs text-muted-foreground">{t(tool.descriptionKey)}</span>
      </span>
    </Link>
  )
}
