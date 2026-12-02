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
