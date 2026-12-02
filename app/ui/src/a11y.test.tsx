import { act, fireEvent, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { axe } from 'vitest-axe'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, TOOLS } from '@/lib/catalog'
import { createTranslator } from '@/lib/i18n/messages'
import type { Job } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { useJobsStore } from '@/lib/stores/jobs'
import { setReducedMotion } from '@/test/setup'
import { renderApp, resetStores } from '@/test/render-app'

const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')

const english = createTranslator('en')

interface ScreenCase {
  name: string
  path: string
  heading: RegExp
}

const SCREENS: ScreenCase[] = [
  { name: 'Home', path: '/', heading: /^(Good morning|Good afternoon|Good evening)$/ },
  { name: 'Welcome', path: '/welcome', heading: /^Everyday files, done on your computer\.$/ },
  { name: 'Files dropped', path: '/dropped', heading: /^What do you want to do\?$/ },
  { name: 'Browse all tools', path: '/tools', heading: /^All tools$/ },
  ...CATEGORIES.map((category) => ({
    name: `Category ${category.id}`,
    path: `/tools/${category.id}`,
    heading: new RegExp(`^${escapeRegExp(english.t(category.nameKey))}$`),
  })),
  ...TOOLS.map(({ category, tool }) => ({
    name: `Tool ${tool.id}`,
    path: `/tools/${category.id}/${tool.id}`,
    heading: new RegExp(`^${escapeRegExp(english.t(tool.nameKey))}$`),
  })),
  { name: 'Queue', path: '/queue', heading: /^Queue$/ },
  { name: 'Settings · General', path: '/settings', heading: /^Settings$/ },
  { name: 'Settings · Storage', path: '/settings/storage', heading: /^Settings$/ },
  { name: 'Settings · About', path: '/settings/about', heading: /^Settings$/ },
  { name: 'AI assistants', path: '/assistants', heading: /^AI assistants$/ },
]

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

describe('criterion 3: light and dark meet WCAG 2.1 AA, and reduced motion removes transitions', () => {
  for (const entry of SCREENS) {
    it(`has no axe violation on ${entry.name}, in light and dark`, async () => {
      for (const theme of ['light', 'dark'] as const) {
        resetStores({ theme })
        const { container, unmount } = renderApp(entry.path)
        expect(await screen.findByRole('heading', { name: entry.heading })).toBeTruthy()
        expect(document.documentElement.dataset.theme).toBe(theme)

        const violations = await violationsIn(container)
        expect(violations).toEqual([])
        unmount()
      }
    })
  }

  it('has no axe violation on the command palette, in light and dark', async () => {
    for (const theme of ['light', 'dark'] as const) {
      resetStores({ theme })
      renderApp('/')
      await screen.findByRole('main')
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
      const dialog = await screen.findByRole('dialog', { name: 'Command palette' })
      expect(document.documentElement.dataset.theme).toBe(theme)
      expect(await violationsIn(dialog.parentElement ?? document.body)).toEqual([])
    }
  })

  it('has no axe violation on the assistant request dialog, in light and dark', async () => {
    for (const theme of ['light', 'dark'] as const) {
      resetStores({ theme })
      renderApp('/')
      await screen.findByRole('main')
      act(() => {
        mockApi.simulateAssistantRequest()
      })
      await screen.findByRole('dialog')
      expect(document.documentElement.dataset.theme).toBe(theme)
      expect(await violationsIn(document.body)).toEqual([])
    }
  })

  it('has no axe violation on a queue with a running and a finished job, in light and dark', async () => {
    for (const theme of ['light', 'dark'] as const) {
      resetStores({ theme })
      renderApp('/queue')
      await screen.findByRole('heading', { name: 'Queue' })
      act(() => {
        useJobsStore
          .getState()
          .setJobs([
            job('running-job', 'compress-video', 'running', 42),
            job('done-job', 'compress-pdf', 'done', 100),
            job('failed-job', 'merge-pdf', 'failed', null),
          ])
      })
      expect(document.documentElement.dataset.theme).toBe(theme)
      expect(await violationsIn(document.body)).toEqual([])
    }
  })

  it('removes every transition and animation when reduced motion is on', () => {
    const reduced =
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?animation: none !important;[\s\S]*?transition: none !important;/
    expect(styles).toMatch(reduced)
  })

  it('shows the still mark without Replay when reduced motion is on', async () => {
    setReducedMotion(true)
    resetStores({ welcomeSeen: false })
    renderApp('/')

    const mark = await screen.findByRole('img', {
      name: 'The Socle mark: the block falls and the pink cornerstone rises to hold it',
    })
    expect(mark.className).toContain('w-[min(58%,300px)]')
    expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull()
  })
})

async function violationsIn(target: Element): Promise<string[]> {
  const results = await axe(target, {
    runOnly: { type: 'tag', values: RULES },
    rules: { 'color-contrast': { enabled: false } },
  })
  return results.violations.map(
    (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
  )
}

function job(id: string, toolId: string, state: Job['state'], progress: number | null): Job {
  return {
    id,
    toolId,
    state,
    origin: 'user',
    createdAt: new Date().toISOString(),
    error: state === 'failed' ? { code: 'job-failed', args: {} } : null,
    items: [
      {
        path: `/home/me/${id}.mov`,
        state,
        progress,
        output: state === 'done' ? `/home/me/${id}-out.mp4` : null,
        keptOriginal: false,
        largerThanOriginal: false,
        inputSize: 4_200_000,
        outputSize: state === 'done' ? 1_100_000 : null,
        error: null,
      },
    ],
  }
}
