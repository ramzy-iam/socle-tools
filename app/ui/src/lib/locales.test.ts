import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

function messageKeys(path: string): string[] {
  const source = readFileSync(path, 'utf8')
  return [...source.matchAll(/^([a-zA-Z][\w-]*) =/gm)].map((match) => match[1])
}

describe('locales: English and French carry the same message keys', () => {
  it('has no key missing on either side', () => {
    const english = messageKeys(resolve(process.cwd(), '../../locales/en/main.ftl'))
    const french = messageKeys(resolve(process.cwd(), '../../locales/fr/main.ftl'))

    expect([...english].sort()).toEqual([...french].sort())
  })
})

const LITERAL_ATTRIBUTE = /(?:aria-label|placeholder|title|alt)="([^"]*\p{L}[^"]*)"/gu
const JSX_TEXT = /<\/?[A-Za-z][^<>]*>\s*([^<>{}]*\p{L}[^<>{}]*)</gu

describe('criterion 1: user-visible text comes from Fluent, not from the interface', () => {
  it('has no literal JSX text or label attribute outside locales', () => {
    const findings: string[] = []
    const root = resolve(process.cwd(), 'src')

    for (const path of interfaceFiles(root)) {
      readFileSync(path, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          const text = firstMatch(JSX_TEXT, line) ?? firstMatch(LITERAL_ATTRIBUTE, line)
          if (text) {
            findings.push(`${relative(root, path)}:${index + 1}: ${text}`)
          }
        })
    }

    expect(findings).toEqual([])
  })
})

function interfaceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return interfaceFiles(path)
    }
    return entry.name.endsWith('.tsx') && !entry.name.includes('.test.') ? [path] : []
  })
}

function firstMatch(pattern: RegExp, line: string): string | null {
  pattern.lastIndex = 0
  const match = pattern.exec(line)
  return match?.[1] ?? null
}
