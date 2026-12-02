import { fireEvent } from '@testing-library/dom'
import { describe, expect, it } from 'vitest'
import type { FileDragEvent } from './api'
import { createMockApi } from './mock'

describe('START-04: in a browser the mock turns DOM file drags into file-drag events', () => {
  it('in a browser, a DOM file drop becomes a file-drag event with the file names', () => {
    const client = createMockApi()
    const received: FileDragEvent[] = []
    const off = client.subscribe('file-drag', (event) => received.push(event))

    fireEvent.dragEnter(window, { dataTransfer: { types: ['Files'], files: [] } })
    fireEvent.drop(window, {
      dataTransfer: {
        types: ['Files'],
        files: [new File(['x'], 'scan.pdf'), new File(['y'], 'photo.png')],
      },
    })

    expect(received).toEqual([{ type: 'enter' }, { type: 'drop', paths: ['scan.pdf', 'photo.png'] }])
    off()
  })

  it('ignores a drag without files, such as reordering rows', () => {
    const client = createMockApi()
    const received: FileDragEvent[] = []
    const off = client.subscribe('file-drag', (event) => received.push(event))

    fireEvent.dragEnter(window, { dataTransfer: { types: ['text/plain'], files: [] } })
    fireEvent.drop(window, { dataTransfer: { types: ['text/plain'], files: [] } })

    expect(received).toEqual([])
    off()
  })
})
