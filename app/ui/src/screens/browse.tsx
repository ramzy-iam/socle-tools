import { Page } from '@/components/page'
import { ToolCard } from '@/components/tool-card'
import { CATEGORIES } from '@/lib/catalog'
import { useFluent } from '@/lib/i18n/context'

export function BrowseScreen() {
  const { t } = useFluent()

  return (
    <Page titleKey="browse-title" descriptionKey="browse-description">
      {CATEGORIES.map((category) => {
        const Icon = category.icon
        return (
          <section key={category.id} className="flex flex-col gap-2.5">
            <h2 className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
              <Icon className="size-4" aria-hidden />
              {t(category.nameKey)}
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {category.tools.map((tool) => (
                <ToolCard key={tool.id} category={category} tool={tool} />
              ))}
            </div>
          </section>
        )
      })}
    </Page>
  )
}
