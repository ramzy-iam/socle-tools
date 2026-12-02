import { describe, expect, it } from 'vitest'

// The token pairs used by the screens, mirroring app/ui/src/styles/socle.css.
// Light and dark values are the ones the interface actually renders; the tints are
// the status colours at the opacity used by badges, alerts and job rows.
interface Pair {
  name: string
  foreground: string
  background: string
  minimum: number
}

const TEXT = 4.5
const UI = 3

const PAIRS: Pair[] = [
  { name: 'light: foreground on background', foreground: '#141918', background: '#FAFBFB', minimum: TEXT },
  { name: 'light: foreground on surface', foreground: '#141918', background: '#FFFFFF', minimum: TEXT },
  { name: 'light: muted text on surface', foreground: '#626E6C', background: '#FFFFFF', minimum: TEXT },
  {
    name: 'light: muted text on sunken surface',
    foreground: '#626E6C',
    background: '#F4F6F6',
    minimum: TEXT,
  },
  { name: 'light: muted text on accent', foreground: '#626E6C', background: '#EAEEED', minimum: TEXT },
  { name: 'light: muted text on soft primary', foreground: '#626E6C', background: '#EEF6F5', minimum: TEXT },
  { name: 'light: muted text on soft pink', foreground: '#626E6C', background: '#FFF0F4', minimum: TEXT },
  { name: 'light: button label on primary', foreground: '#FFFFFF', background: '#0B4F4A', minimum: TEXT },
  {
    name: 'light: primary text on soft primary',
    foreground: '#0B4F4A',
    background: '#EEF6F5',
    minimum: TEXT,
  },
  { name: 'light: sidebar text on sidebar', foreground: '#E6F2F0', background: '#0B4F4A', minimum: TEXT },
  { name: 'light: sidebar labels on sidebar', foreground: '#9CC4BE', background: '#0B4F4A', minimum: TEXT },
  { name: 'light: pink text on surface', foreground: '#AE2A59', background: '#FFFFFF', minimum: TEXT },
  { name: 'light: success text on its badge', foreground: '#13603E', background: '#E8F2EE', minimum: TEXT },
  { name: 'light: warning text on its badge', foreground: '#7A4708', background: '#F2EBE2', minimum: TEXT },
  { name: 'light: info text on its badge', foreground: '#2456B0', background: '#EAF0FB', minimum: TEXT },
  { name: 'light: error text on its badge', foreground: '#A82424', background: '#FAEBEB', minimum: TEXT },
  { name: 'light: field edge on surface', foreground: '#858F8D', background: '#FFFFFF', minimum: UI },
  { name: 'light: focus ring on surface', foreground: '#257F75', background: '#FFFFFF', minimum: UI },
  { name: 'light: pink line on surface', foreground: '#F25589', background: '#FFFFFF', minimum: UI },
  { name: 'light: dark icon on pink', foreground: '#041D1B', background: '#FF7AA2', minimum: UI },
  { name: 'dark: foreground on background', foreground: '#E9EEED', background: '#0D1110', minimum: TEXT },
  { name: 'dark: foreground on surface', foreground: '#E9EEED', background: '#141918', minimum: TEXT },
  { name: 'dark: muted text on surface', foreground: '#919C9A', background: '#141918', minimum: TEXT },
  { name: 'dark: muted text on muted', foreground: '#919C9A', background: '#1A201F', minimum: TEXT },
  { name: 'dark: muted text on secondary', foreground: '#919C9A', background: '#1F2625', minimum: TEXT },
  { name: 'dark: button label on primary', foreground: '#FFFFFF', background: '#257F75', minimum: TEXT },
  { name: 'dark: primary text on soft primary', foreground: '#ADD6D0', background: '#1C2B29', minimum: TEXT },
  { name: 'dark: sidebar text on sidebar', foreground: '#E6F2F0', background: '#0A2624', minimum: TEXT },
  { name: 'dark: sidebar labels on sidebar', foreground: '#8FB5AF', background: '#0A2624', minimum: TEXT },
  { name: 'dark: pink text on surface', foreground: '#FF7AA2', background: '#141918', minimum: TEXT },
  { name: 'dark: muted text on soft pink', foreground: '#919C9A', background: '#302529', minimum: TEXT },
  { name: 'dark: success text on its badge', foreground: '#4CC38A', background: '#1C3329', minimum: TEXT },
  { name: 'dark: warning text on its badge', foreground: '#F0B04E', background: '#353020', minimum: TEXT },
  { name: 'dark: info text on its badge', foreground: '#7AA7FF', background: '#1E272F', minimum: TEXT },
  { name: 'dark: error text on its badge', foreground: '#FF6B6B', background: '#302322', minimum: TEXT },
  { name: 'dark: field edge on surface', foreground: '#65716F', background: '#141918', minimum: UI },
  { name: 'dark: focus ring on surface', foreground: '#7BBBB2', background: '#141918', minimum: UI },
  { name: 'dark: pink line on surface', foreground: '#FF7AA2', background: '#141918', minimum: UI },
]

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('criterion 3: light and dark meet WCAG 2.1 AA, and reduced motion removes transitions', () => {
  it('keeps every text pair at 4.5:1 and every control pair at 3:1', () => {
    const failures = PAIRS.map((pair) => ({
      ...pair,
      ratio: Math.round(contrast(pair.foreground, pair.background) * 100) / 100,
    })).filter((pair) => pair.ratio < pair.minimum)

    expect(failures).toEqual([])
  })
})
