import { describe, expect, it } from 'vitest'
import type jsPDF from 'jspdf'
import { getPdfItemLines, getPdfItemRowHeight } from './QuotePDF'

describe('quote PDF item layout', () => {
  it('keeps every wrapped line and grows the table row', () => {
    const doc = {
      splitTextToSize: (label: string) => [label.slice(0, 12), label.slice(12)],
    } as unknown as jsPDF

    const lines = getPdfItemLines(doc, 'Nome de produto muito longo', 40)

    expect(lines).toHaveLength(2)
    expect(getPdfItemRowHeight(lines.length)).toBeGreaterThan(7)
  })
})
