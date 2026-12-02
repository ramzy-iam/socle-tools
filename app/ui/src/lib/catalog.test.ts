import { describe, expect, it } from 'vitest'
import { COMPRESSING_TOOL_IDS, isCompressingTool, TOOLS } from './catalog'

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
