import { existsSync, readdirSync, readFileSync } from 'node:fs'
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

describe('FND-08 criterion 1: user-visible text comes from Fluent, not from the interface', () => {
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

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return sourceFiles(path)
    }
    const source = entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')
    return source && !entry.name.includes('.test.') ? [path] : []
  })
}

describe('NO-MCP: AI assistants are not part of the app', () => {
  it('NO-MCP criterion 5: assistant screens, routes, imports and Fluent keys are gone', () => {
    const root = resolve(process.cwd(), 'src')
    for (const folder of ['screens/assistants', 'components/assistants', 'lib/stores/assistants.ts']) {
      expect(existsSync(resolve(root, folder)), folder).toBe(false)
    }

    const routes = readFileSync(resolve(root, 'app/routes.tsx'), 'utf8')
    expect(routes).not.toContain('/assistants')

    for (const path of sourceFiles(root)) {
      const source = readFileSync(path, 'utf8')
      for (const importPath of [
        '@/screens/assistants',
        '@/components/assistants',
        '@/lib/stores/assistants',
        'assets/brand/assistants',
      ]) {
        expect(source, `${relative(root, path)} imports ${importPath}`).not.toContain(importPath)
      }
    }

    for (const locale of ['en', 'fr']) {
      const keys = messageKeys(resolve(process.cwd(), `../../locales/${locale}/main.ftl`))
      const assistantKeys = keys.filter(
        (key) =>
          key.startsWith('assistants-') ||
          key === 'nav-assistants' ||
          key === 'queue-assistant' ||
          key.includes('assistant-activity'),
      )
      expect(assistantKeys).toEqual([])
    }
  })
})

function firstMatch(pattern: RegExp, line: string): string | null {
  pattern.lastIndex = 0
  const match = pattern.exec(line)
  return match?.[1] ?? null
}
