import { act, fireEvent, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { axe } from 'vitest-axe'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, TOOLS } from '@/lib/catalog'
import { createTranslator } from '@/lib/i18n/messages'
import type { Job } from '@/lib/api/api'
import { mockApi } from '@/lib/api/mock'
import { useDroppedFilesStore } from '@/lib/stores/dropped-files'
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
  { name: 'Home', path: '/', heading: /^Home$/ },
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

  it('START-15 criterion 7: loading indicators pulse gently with reduced motion', () => {
    expect(styles).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.queue-progress-indeterminate \{[\s\S]*?animation: queue-progress-pulse 1\.6s ease-in-out infinite !important;/,
    )
    expect(styles).toMatch(/@keyframes queue-progress-pulse \{[\s\S]*?opacity: 0\.35;/)
  })

  it('has no axe violation on Home with the search results open, in light and dark', async () => {
    for (const theme of ['light', 'dark'] as const) {
      resetStores({ theme })
      const { container, unmount } = renderApp('/')
      const input = await screen.findByRole('combobox', { name: 'What do you want to do?' })

      fireEvent.change(input, { target: { value: 'smaller' } })
      await screen.findByRole('listbox', { name: 'Matching tools' })

      expect(document.documentElement.dataset.theme).toBe(theme)
      expect(await violationsIn(container)).toEqual([])
      unmount()
    }
  })

  it('has no axe violation on a tool screen with dropped files listed, in light and dark', async () => {
    for (const theme of ['light', 'dark'] as const) {
      resetStores({ theme })
      useDroppedFilesStore.getState().setFiles([
        { path: 'C:\\Users\\you\\Documents\\scan.pdf', kind: 'pdf', format: 'pdf', error: null },
        { path: 'C:\\Users\\you\\Documents\\photo.png', kind: 'image', format: 'png', error: null },
      ])
      useDroppedFilesStore.getState().assignToTool('compress-pdf')

      const { container, unmount } = renderApp('/tools/pdf/compress-pdf')
      await screen.findByRole('heading', { name: 'Compress PDF' })
      await screen.findAllByTestId('file-row')

      expect(document.documentElement.dataset.theme).toBe(theme)
      expect(await violationsIn(container)).toEqual([])
      unmount()
    }
  })

  it('keeps the files-arriving highlight still when reduced motion is on', async () => {
    setReducedMotion(true)
    resetStores()
    renderApp('/')
    const card = (await screen.findByRole('heading', { name: 'Drop your files here' })).closest('section')

    act(() => {
      mockApi.simulateFileDrag({ type: 'enter' })
    })

    expect(card?.getAttribute('data-dragging')).toBe('true')
    expect(card?.getAttribute('style')).toBeNull()
    expect(card?.className).toContain('transition-[box-shadow]')
    expect(styles).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?transition: none !important;/)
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
    skipped: 0,
    createdAt: new Date().toISOString(),
    error: state === 'failed' ? { code: 'job-failed', args: {} } : null,
    items: [
      {
        path: `/home/me/${id}.mov`,
        state,
        progress,
        output: state === 'done' ? `/home/me/${id}-out.mp4` : null,
        outputs:
          state === 'done' ? [{ path: `/home/me/${id}-out.mp4`, size: 1_100_000, keptOriginal: false }] : [],
        keptOriginal: false,
        largerThanOriginal: false,
        inputSize: 4_200_000,
        outputSize: state === 'done' ? 1_100_000 : null,
        notice: null,
        error: null,
      },
    ],
  }
}
