import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Segmented } from './segmented'

type Format = 'jpg' | 'png' | 'webp'

function SegmentedHarness() {
  const [value, setValue] = useState<Format>('jpg')
  return (
    <Segmented<Format>
      label="Format"
      value={value}
      options={[
        { value: 'jpg', label: 'JPG' },
        { value: 'png', label: 'PNG' },
        { value: 'webp', label: 'WEBP' },
      ]}
      onChange={setValue}
    />
  )
}

function radio(name: string) {
  return screen.getByRole('radio', { name })
}

describe('Segmented', () => {
  it('START-15 criterion 1: only the chosen option is in the tab order and the keys move it', () => {
    render(<SegmentedHarness />)

    expect(radio('JPG').tabIndex).toBe(0)
    expect(radio('PNG').tabIndex).toBe(-1)
    expect(radio('WEBP').tabIndex).toBe(-1)

    fireEvent.keyDown(radio('JPG'), { key: 'End' })
    expect(radio('WEBP').getAttribute('aria-checked')).toBe('true')
    expect(radio('WEBP').tabIndex).toBe(0)
    expect(radio('JPG').tabIndex).toBe(-1)

    fireEvent.keyDown(radio('WEBP'), { key: 'ArrowLeft' })
    expect(radio('PNG').getAttribute('aria-checked')).toBe('true')
    expect(radio('PNG').tabIndex).toBe(0)

    fireEvent.keyDown(radio('PNG'), { key: 'Home' })
    expect(radio('JPG').getAttribute('aria-checked')).toBe('true')
    expect(radio('JPG').tabIndex).toBe(0)
    expect(radio('PNG').tabIndex).toBe(-1)
  })

  it('START-15 criterion 2: the chosen option is lighter with a white, bolder label in dark mode', () => {
    render(<SegmentedHarness />)

    const chosen = radio('JPG')
    expect(chosen.className).toContain('dark:bg-neutral-700')
    expect(chosen.className).toContain('dark:border-neutral-600')
    expect(chosen.className).toContain('dark:text-neutral-0')
    expect(chosen.className).toContain('dark:font-semibold')
    expect(radio('PNG').className).not.toContain('dark:bg-neutral-700')
  })

  it('START-15 criterion 4: the selector fills its panel and its options share the width', () => {
    render(<SegmentedHarness />)

    const group = screen.getByRole('radiogroup', { name: 'Format' })
    expect(group.className).toContain('w-full')

    for (const name of ['JPG', 'PNG', 'WEBP']) {
      expect(radio(name).className).toContain('flex-auto')
      expect(radio(name).className).toContain('justify-center')
    }
  })

  it('moves the selection and focus with the arrow keys, Home and End', () => {
    render(<SegmentedHarness />)

    expect(radio('JPG').tabIndex).toBe(0)
    expect(radio('PNG').tabIndex).toBe(-1)
    radio('JPG').focus()

    fireEvent.keyDown(radio('JPG'), { key: 'ArrowRight' })
    expect(radio('PNG').getAttribute('aria-checked')).toBe('true')
    expect(radio('PNG').tabIndex).toBe(0)
    expect(document.activeElement).toBe(radio('PNG'))

    fireEvent.keyDown(radio('PNG'), { key: 'ArrowDown' })
    expect(radio('WEBP').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('WEBP'))

    fireEvent.keyDown(radio('WEBP'), { key: 'ArrowRight' })
    expect(radio('JPG').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('JPG'))

    fireEvent.keyDown(radio('JPG'), { key: 'ArrowLeft' })
    expect(radio('WEBP').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('WEBP'))

    fireEvent.keyDown(radio('WEBP'), { key: 'Home' })
    expect(radio('JPG').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('JPG'))

    fireEvent.keyDown(radio('JPG'), { key: 'End' })
    expect(radio('WEBP').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('WEBP'))
  })
})
