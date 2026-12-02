import { findCategory, findTool } from './catalog'

// The Fluent key naming a route, used by the Back button to name where it returns.
export function screenLabelKey(pathname: string): string {
  if (pathname === '/queue') {
    return 'queue-title'
  }
  if (pathname === '/assistants') {
    return 'assistants-title'
  }
  if (pathname === '/settings') {
    return 'settings-title'
  }
  if (pathname === '/settings/storage') {
    return 'storage-title'
  }
  if (pathname === '/settings/about') {
    return 'about-title'
  }
  if (pathname === '/welcome') {
    return 'welcome-title'
  }
  if (pathname === '/dropped') {
    return 'dropped-title'
  }
  if (pathname === '/tools' || pathname === '/tools/') {
    return 'browse-title'
  }

  const toolMatch = /^\/tools\/[^/]+\/([^/]+)\/?$/.exec(pathname)
  if (toolMatch) {
    const entry = findTool(toolMatch[1])
    if (entry) {
      return entry.tool.nameKey
    }
  }

  const categoryMatch = /^\/tools\/([^/]+)\/?$/.exec(pathname)
  if (categoryMatch) {
    const category = findCategory(categoryMatch[1])
    if (category) {
      return category.nameKey
    }
  }

  return 'nav-home'
}
