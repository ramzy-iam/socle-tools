import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, COMPRESSING_TOOL_IDS, findCategory, findTool, isCompressingTool, TOOLS } from './catalog'

const tools = TOOLS.map((entry) => entry.tool)

describe('criterion 3: the compressing tools are listed once', () => {
  it('keeps one shared list that matches the compress tools of the catalogue', () => {
    const compressTools = tools
      .map((tool) => tool.id)
      .filter((id) => id.startsWith('compress-'))
      .sort()

    expect([...COMPRESSING_TOOL_IDS].sort()).toEqual(compressTools)
    for (const tool of tools) {
      expect(isCompressingTool(tool.id)).toBe(compressTools.includes(tool.id))
    }
  })
})

const EXPECTED_TOOLS: [string, readonly string[]][] = [
  ['pdf', ['merge-pdf', 'split-pdf', 'compress-pdf', 'pdf-images', 'images-pdf']],
  ['images', ['convert-images', 'compress-images', 'resize-images']],
  ['video', ['convert-video', 'compress-video', 'extract-audio', 'convert-audio', 'download-video']],
]

describe('START-03 criterion 5: a tool from a later version is not shown', () => {
  it('lists exactly the tools of 0.1, by category', () => {
    expect(CATEGORIES.map((category) => category.id)).toEqual(EXPECTED_TOOLS.map(([id]) => id))

    for (const [index, category] of CATEGORIES.entries()) {
      expect(category.tools.map((tool) => tool.id)).toEqual(EXPECTED_TOOLS[index][1])
    }
  })

  it('gives every tool a name, a description and search words in English and French', () => {
    const english = messageKeys(resolve(process.cwd(), '../../locales/en/main.ftl'))
    const french = messageKeys(resolve(process.cwd(), '../../locales/fr/main.ftl'))
    const missing: string[] = []

    for (const { tool } of TOOLS) {
      for (const field of ['name', 'description', 'keywords']) {
        const key = `tool-${tool.id}-${field}`
        if (!english.has(key)) {
          missing.push(`en:${key}`)
        }
        if (!french.has(key)) {
          missing.push(`fr:${key}`)
        }
      }
    }

    expect(missing).toEqual([])
  })
})

describe('Download video is a tool of the Video category and there is no Download category', () => {
  it('lists Download video with the video tools and has no Download category', () => {
    const entry = findTool('download-video')

    expect(entry?.category.id).toBe('video')
    expect(findCategory('download')).toBeUndefined()
    expect(CATEGORIES.map((category) => category.id)).not.toContain('download')
  })
})

function messageKeys(path: string): Set<string> {
  const source = readFileSync(path, 'utf8')
  return new Set([...source.matchAll(/^([a-zA-Z][\w-]*) =/gm)].map((match) => match[1]))
}
