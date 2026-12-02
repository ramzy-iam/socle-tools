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
    <Page titleKey={category.nameKey} descriptionKey={category.descriptionKey}>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {category.tools.map((tool) => (
          <ToolCard key={tool.id} category={category} tool={tool} />
        ))}
      </div>
    </Page>
  )
}
