import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { RadioCards, Slider } from './controls'

type Level = 'recommended' | 'strong'

function RadioCardsHarness() {
  const [value, setValue] = useState<Level>('recommended')
  return (
    <RadioCards<Level>
      label="Level"
      value={value}
      options={[
        { value: 'recommended', label: 'Recommended', hint: 'Same look' },
        { value: 'strong', label: 'Strong', hint: 'Smaller' },
      ]}
      onChange={setValue}
    />
  )
}

function SliderHarness() {
  const [value, setValue] = useState(85)
  return <Slider id="quality" label="Quality" value={value} min={40} max={100} onChange={setValue} />
}

function radio(name: string | RegExp) {
  return screen.getByRole('radio', { name })
}

describe('controls', () => {
  it('moves the RadioCards selection and focus with the arrow keys', () => {
    render(<RadioCardsHarness />)

    fireEvent.keyDown(radio(/^Recommended/), { key: 'ArrowDown' })
    expect(radio(/^Strong/).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio(/^Strong/))

    fireEvent.keyDown(radio(/^Strong/), { key: 'ArrowUp' })
    expect(radio(/^Recommended/).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio(/^Recommended/))
  })

  it('shows a focus ring on the Slider knob when the input has focus', () => {
    render(<SliderHarness />)

    const input = screen.getByRole('slider', { name: /Quality/ })
    input.focus()
    expect(document.activeElement).toBe(input)

    const knob = input.parentElement?.querySelector('span[aria-hidden]')
    expect(knob).not.toBeNull()
    expect(knob?.previousElementSibling).toBe(input)
    expect(knob?.className).toContain('peer-focus-visible:ring-2')
  })
})
