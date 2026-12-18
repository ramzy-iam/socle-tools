import { describe, expect, it } from 'vitest'
import { TOOLS } from './catalog'
import { createTranslator } from './i18n/messages'
import { ACTIONS, searchActions, searchTools } from './search'

const english = createTranslator('en')

function toolIds(query: string): string[] {
  return searchTools(query, english.t).map((entry) => entry.tool.id)
}

describe('START-03 criterion 2: the matcher understands everyday words in every language', () => {
  it('ignores case and accents', () => {
    expect(toolIds('VIDEO')).toEqual(toolIds('vidéo'))
    expect(toolIds('vidéo')).toEqual(toolIds('video'))
  })

  it('needs every word to match', () => {
    const results = toolIds('compress pdf')
    const videoTools: readonly string[] = TOOLS.filter((entry) => entry.category.id === 'video').map(
      (entry) => entry.tool.id,
    )

    expect(results[0]).toBe('compress-pdf')
    expect(results.filter((id) => videoTools.includes(id))).toEqual([])
  })

  it('ranks a name match before a keyword match before a description match', () => {
    function fakeTranslate(id: string): string {
      if (id === 'tool-merge-pdf-name' || id === 'tool-split-pdf-keywords') {
        return 'zebra'
      }
      if (id === 'tool-compress-pdf-description') {
        return 'zebra'
      }
      return ''
    }

    expect(searchTools('zebra', fakeTranslate).map((entry) => entry.tool.id)).toEqual([
      'merge-pdf',
      'split-pdf',
      'compress-pdf',
    ])
  })

  it('lists every tool in catalog order when the query is empty', () => {
    expect(toolIds('')).toEqual(TOOLS.map((entry) => entry.tool.id))
  })
})

describe('START-03 criterion 3: the palette finds actions the same way', () => {
  it('lists Queue, Report a problem and Settings in the prototype order', () => {
    expect(ACTIONS.map((action) => action.id)).toEqual(['queue', 'report', 'settings'])
    expect(searchActions('', english.t).map((action) => action.id)).toEqual(['queue', 'report', 'settings'])
  })
})

describe('DL-08 criterion 1: Download media is found by audio words too', () => {
  it('is named Download media, described as a video or audio link, and found by audio, music, mp3 and podcast', () => {
    expect(english.t('tool-download-video-name')).toBe('Download media')
    expect(english.t('tool-download-video-description')).toBe('From a video or audio link')
    for (const word of ['audio', 'music', 'mp3', 'podcast']) {
      expect(toolIds(word)).toContain('download-video')
    }
    expect(toolIds('musique')).toEqual([])
    expect(searchTools('musique', createTranslator('fr').t).map((entry) => entry.tool.id)).toContain(
      'download-video',
    )
  })
})
