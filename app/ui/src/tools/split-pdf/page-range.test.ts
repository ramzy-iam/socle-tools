import { describe, expect, it } from 'vitest'
import { parsePageRange } from './page-range'

describe('parsePageRange', () => {
  it('reads single pages and ranges in the order they are typed', () => {
    expect(parsePageRange('1-3, 7, 10-12', 20)).toEqual({
      pages: [1, 2, 3, 7, 10, 11, 12],
      error: null,
    })
  })

  it('reports the page that does not exist', () => {
    expect(parsePageRange('25', 20)).toEqual({ pages: [], error: { kind: 'missing', page: 25 } })
    expect(parsePageRange('18-25', 20)).toEqual({ pages: [], error: { kind: 'missing', page: 25 } })
  })

  it('rejects anything that is not a page or a range', () => {
    for (const input of ['', 'abc', '1-', '-3', '4-2', '1,,2']) {
      expect(parsePageRange(input, 20).error).toEqual({ kind: 'format' })
    }
  })

  it('keeps a repeated page once', () => {
    expect(parsePageRange('2, 2, 1-2', 20).pages).toEqual([2, 1])
  })
})
