export type PageRangeError = { kind: 'format' } | { kind: 'missing'; page: number }

export interface PageRange {
  pages: number[]
  error: PageRangeError | null
}

export function parsePageRange(input: string, pageCount: number): PageRange {
  const pages: number[] = []

  for (const token of input.split(',')) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token.trim())
    if (!match) {
      return { pages: [], error: { kind: 'format' } }
    }

    const start = Number(match[1])
    const end = match[2] ? Number(match[2]) : start
    if (start > end) {
      return { pages: [], error: { kind: 'format' } }
    }
    if (start < 1 || end > pageCount) {
      return { pages: [], error: { kind: 'missing', page: start < 1 ? start : end } }
    }

    for (let page = start; page <= end; page += 1) {
      if (!pages.includes(page)) {
        pages.push(page)
      }
    }
  }

  return { pages, error: null }
}
