import { useParams } from '@tanstack/react-router'
import { Page } from '@/components/page'
import { ToolCard } from '@/components/tool-card'
import { CATEGORIES } from '@/lib/catalog'
import { NotFoundScreen } from './not-found'

export function CategoryScreen() {
  const { categoryId } = useParams({ from: '/tools/$categoryId' })
  // Searching the catalogue directly keeps the literal tool types that ToolCard expects.
  const category = CATEGORIES.find((entry) => entry.id === categoryId)

  if (!category) {
    return <NotFoundScreen />
  }

  return (
    <Page titleKey={category.nameKey}>
      <div className="flex max-w-[640px] flex-col overflow-hidden rounded-lg bg-surface shadow-[0_0_0_1px_var(--border)]">
        {category.tools.map((tool) => (
          <ToolCard key={tool.id} category={category} tool={tool} variant="row" />
        ))}
      </div>
    </Page>
  )
}
