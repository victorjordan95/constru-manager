import { describe, expect, it, vi } from 'vitest'
import { PrintButton, printPage } from './PrintButton'

describe('printPage', () => {
  it('calls window.print', () => {
    const print = vi.fn()
    vi.stubGlobal('window', { print })

    printPage()

    expect(print).toHaveBeenCalledTimes(1)

    vi.unstubAllGlobals()
  })
})

describe('PrintButton', () => {
  it('renders a native button with an accessible label and no-print class', () => {
    const element = PrintButton({})

    expect(element.type).toBe('button')
    expect(element.props.type).toBe('button')
    expect(element.props['aria-label']).toBe('Imprimir')
    expect(element.props.className).toContain('no-print')
    expect(element.props.children).toBe('Imprimir')
  })

  it('wires button clicks to window.print', () => {
    const print = vi.fn()
    vi.stubGlobal('window', { print })

    const element = PrintButton({})
    element.props.onClick()

    expect(print).toHaveBeenCalledTimes(1)

    vi.unstubAllGlobals()
  })
})
