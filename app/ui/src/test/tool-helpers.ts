import { fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { api, type Job, type StartJobInput } from '@/lib/api/api'
import { renderApp, resetStores } from './render-app'

export function openTool(categoryId: string, toolId: string) {
  resetStores()
  return renderApp(`/tools/${categoryId}/${toolId}`)
}

export async function addImages(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: 'Add images' }))
  await screen.findByText('IMG_4012.HEIC')
}

export async function addPdfs(label: 'Add PDFs' | 'Add a PDF' = 'Add PDFs'): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: label }))
  await screen.findByText('report-2026.pdf')
}

export function mockStartJob(state: 'running' | 'done' | 'failed' = 'running', error: Job['error'] = null) {
  return vi.spyOn(api, 'start_job').mockImplementation(async (input: StartJobInput): Promise<Job> => ({
    id: `test-${input.toolId}`,
    toolId: input.toolId,
    state,
    origin: input.origin ?? 'user',
    skipped: 0,
    createdAt: new Date().toISOString(),
    error,
    items: input.files.map((path) => ({
      path,
      state,
      progress: state === 'running' ? 40 : 100,
      speed: null,
      eta: null,
      finishing: false,
      output: state === 'done' ? `${path}-out` : null,
      outputs: state === 'done' ? [{ path: `${path}-out`, size: 250_000, keptOriginal: false }] : [],
      keptOriginal: false,
      largerThanOriginal: false,
      inputSize: 1_000_000,
      outputSize: state === 'done' ? 250_000 : null,
      notice: null,
      error: null,
    })),
  }))
}

export function startInput(spy: ReturnType<typeof mockStartJob>): StartJobInput {
  const input = spy.mock.calls.at(-1)?.[0]
  if (!input) {
    throw new Error('start_job was not called')
  }
  return input
}

export function fileNames(): string[] {
  return screen.getAllByTestId('file-row').map((row) => row.querySelector('b')?.textContent ?? '')
}

export function dragRow(from: number, to: number): void {
  const rows = screen.getAllByTestId('file-row')
  const store = new Map<string, string>()
  const dataTransfer = {
    types: ['text/plain'],
    files: [],
    setData: (type: string, value: string) => store.set(type, value),
    getData: (type: string) => store.get(type) ?? '',
    effectAllowed: 'move',
  }
  fireEvent.dragStart(rows[from], { dataTransfer })
  fireEvent.dragOver(rows[to], { dataTransfer })
  fireEvent.drop(rows[to], { dataTransfer })
}
