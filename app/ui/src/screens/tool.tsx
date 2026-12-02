import { useParams } from '@tanstack/react-router'
import { findTool } from '@/lib/catalog'
import { TOOL_PAGES } from '@/tools'
import { NotFoundScreen } from './not-found'

export function ToolScreen() {
  const { toolId } = useParams({ from: '/tools/$categoryId/$toolId' })
  const entry = findTool(toolId)

  if (!entry) {
    return <NotFoundScreen />
  }

  const ToolPage = TOOL_PAGES[entry.tool.id]
  return <ToolPage />
}
