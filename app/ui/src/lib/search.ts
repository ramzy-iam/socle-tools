import type { LucideIcon } from 'lucide-react'
import { CircleExclamationPoint, List, Settings } from 'lucide-react'
import { TOOLS, type ToolEntry } from './catalog'

export type ActionId = 'queue' | 'settings' | 'report'

export interface ActionDefinition {
  readonly id: ActionId
  readonly labelKey: string
  readonly keywordsKey: string
  readonly icon: LucideIcon
  readonly to: '/queue' | '/settings' | '/settings/about'
}

// The palette's "Go to" entries; the same matcher as the Home field (ARCHITECTURE §7.2).
export const ACTIONS = [
  {
    id: 'queue',
    labelKey: 'action-queue',
    keywordsKey: 'action-queue-keywords',
    icon: List,
    to: '/queue',
  },
  {
    id: 'settings',
    labelKey: 'action-settings',
    keywordsKey: 'action-settings-keywords',
    icon: Settings,
    to: '/settings',
  },
  {
    id: 'report',
    labelKey: 'action-report',
    keywordsKey: 'action-report-keywords',
    icon: CircleExclamationPoint,
    to: '/settings/about',
  },
] as const satisfies readonly ActionDefinition[]

export interface SearchResults {
  readonly tools: ToolEntry[]
  readonly actions: ActionDefinition[]
}

type Translate = (id: string) => string

export function searchTools(query: string, t: Translate): ToolEntry[] {
  const terms = queryTerms(query)
  if (terms.length === 0) {
    return [...TOOLS]
  }

  return TOOLS.map((entry) => ({ entry, score: toolScore(entry, terms, t) }))
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((candidate) => candidate.entry)
}

export function searchActions(query: string, t: Translate): ActionDefinition[] {
  const terms = queryTerms(query)
  if (terms.length === 0) {
    return [...ACTIONS]
  }

  return ACTIONS.map((action) => ({ action, score: actionScore(action, terms, t) }))
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((candidate) => candidate.action)
}

export function search(query: string, t: Translate): SearchResults {
  return { tools: searchTools(query, t), actions: searchActions(query, t) }
}

function toolScore(entry: ToolEntry, terms: readonly string[], t: Translate): number {
  const name = normalize(t(entry.tool.nameKey))
  const description = normalize(t(entry.tool.descriptionKey))
  const keywords = normalize(t(`tool-${entry.tool.id}-keywords`))
  return score(terms, name, description, keywords)
}

function actionScore(action: ActionDefinition, terms: readonly string[], t: Translate): number {
  const name = normalize(t(action.labelKey))
  const keywords = normalize(t(action.keywordsKey))
  return score(terms, name, '', keywords)
}

function score(terms: readonly string[], name: string, description: string, keywords: string): number {
  let total = 0
  for (const term of terms) {
    if (name.startsWith(term)) {
      total += 100
    } else if (name.includes(term)) {
      total += 60
    } else if (keywords.includes(term)) {
      total += 30
    } else if (description.includes(term)) {
      total += 10
    } else {
      return 0
    }
  }
  return total
}

function queryTerms(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean)
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
}
