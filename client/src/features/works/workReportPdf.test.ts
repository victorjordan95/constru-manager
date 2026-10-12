import { describe, expect, it } from 'vitest'
import type { WorkDetail } from './types'
import { createWorkReportPdf } from './workReportPdf'

function makeWork(overrides: Partial<WorkDetail> = {}): WorkDetail {
  return {
    id: 'work-1', code: 'OBR-000001', propertyType: null, areaM2: null, description: null,
    name: 'Reforma da Cozinha & Área Externa',
    address: 'Rua das Flores, 100',
    status: 'IN_PROGRESS',
    plannedStartAt: '2026-09-01T00:00:00.000Z',
    plannedEndAt: '2026-10-15T00:00:00.000Z',
    responsibleUser: { id: 'user-1', email: 'responsavel@constru.dev' },
    clientId: 'client-1',
    clientName: 'Cliente de Teste',
    quoteNumber: 42,
    saleId: 'sale-1',
    total: 125000,
    paidAmount: 50000,
    progress: 40,
    stageCounts: { done: 2, doing: 1, planned: 2 },
    overdue: false,
    nextStage: null,
    stages: [{
      id: 'stage-1',
      name: 'Instalação elétrica',
      order: 0,
      status: 'IN_PROGRESS',
      dueDate: '2026-09-20T00:00:00.000Z',
      completedAt: null,
      responsibleUser: { id: 'user-1', email: 'responsavel@constru.dev' },
      overdue: false,
    }],
    notes: [{
      id: 'note-1',
      body: 'Cliente aprovou a troca dos revestimentos.',
      authorUser: { id: 'user-1', email: 'admin@constru.dev' },
      createdAt: '2026-09-05T12:00:00.000Z',
    }],
    files: [{
      id: 'file-1',
      originalName: 'projeto-final.pdf',
      category: 'PROJECT',
      description: 'Projeto aprovado',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      uploadedByUser: { id: 'user-1', email: 'admin@constru.dev' },
      createdAt: '2026-09-04T12:00:00.000Z',
      downloadUrl: 'https://assets.example.test/project.pdf',
      shareToken: 'file-1.assinatura',
      clientVisible: false,
    }],
    diaryEntries: [{
      id: 'diary-1',
      body: 'A equipe iniciou a instalação elétrica.',
      happenedAt: '2026-09-04T00:00:00.000Z',
      authorUser: { id: 'user-1', email: 'admin@constru.dev' },
      createdAt: '2026-09-04T12:00:00.000Z',
      clientVisible: false,
      files: [],
    }],
    history: [{
      id: 'history-1',
      action: 'WORK_STAGE_CREATED',
      entityType: 'WORK_STAGE',
      entityId: 'stage-1',
      metadata: null,
      actorUser: { id: 'user-1', email: 'admin@constru.dev' },
      createdAt: '2026-09-01T12:00:00.000Z',
    }],
    ...overrides,
  }
}

describe('work report PDF', () => {
  it('creates a non-empty PDF with a normalized filename and work content', () => {
    const report = createWorkReportPdf(makeWork())

    expect(report.filename).toBe('relatorio-obra-reforma-da-cozinha-area-externa.pdf')
    expect(report.document.getNumberOfPages()).toBeGreaterThanOrEqual(1)
    const pdfBytes = report.document.output('arraybuffer') as ArrayBuffer
    expect(pdfBytes.byteLength).toBeGreaterThan(1000)
    const pdfText = new TextDecoder('latin1').decode(pdfBytes)
    expect(pdfText).toContain('RELATÓRIO DA OBRA')
    expect(pdfText).toContain('CRONOGRAMA')
    // Anexos viram link clicável permanente, resolvido pela rota pública.
    expect(pdfText).toContain('/public/work-files/file-1.assinatura')
  })

  it('keeps generating when optional work data is empty', () => {
    const report = createWorkReportPdf(makeWork({
      name: 'Obra sem detalhes',
      address: null,
      responsibleUser: null,
      plannedStartAt: null,
      plannedEndAt: null,
      stages: [],
      notes: [],
      files: [],
      diaryEntries: [],
      history: [],
    }))

    expect(report.filename).toBe('relatorio-obra-obra-sem-detalhes.pdf')
    expect(() => report.document.output('arraybuffer')).not.toThrow()
  })

  it('includes the complete financial closing when supplied', () => {
    const report = createWorkReportPdf(makeWork({ status: 'COMPLETED' }), {
      budgetLines: [{ id: 'budget-1', description: 'Piso', amount: 80000, stageId: null }],
      costs: [{ id: 'cost-1', description: 'Piso instalado', amount: 75000, stageId: null, category: 'Material', status: 'PAID', supplierName: 'Casa do Piso', quantity: '25', unit: 'm²', unitAmount: 3000, incurredAt: '2026-09-03T00:00:00.000Z', dueDate: null, receiptFileId: 'file-1', paidAt: '2026-09-05T12:00:00.000Z', paidAmount: 75000, remainingAmount: 0, payments: [{ id: 'payment-1', amount: 25000, paidAt: '2026-09-04T00:00:00.000Z', createdAt: '2026-09-04T00:00:00.000Z' }, { id: 'payment-2', amount: 50000, paidAt: '2026-09-05T00:00:00.000Z', createdAt: '2026-09-05T00:00:00.000Z' }] }],
      budgetRevisions: [{ id: 'revision-1', version: 1, note: 'Base aprovada', total: 80000, createdAt: '2026-09-01T00:00:00.000Z' }],
      financialClosures: [{ id: 'closure-1', snapshot: { baselineBudget: 80000, currentBudget: 80000 }, createdAt: '2026-09-06T00:00:00.000Z', reopenedAt: null }],
      closingCheck: { ready: true, blockers: [] },
      summary: { revenue: 150000, budget: 80000, paid: 75000, committed: 0, cancelled: 0, recorded: 75000, forecast: 80000, margin: 70000, marginPercent: 46.6 },
    })
    expect(report.document.getNumberOfPages()).toBeGreaterThanOrEqual(1)
    const pdfText = new TextDecoder('latin1').decode(report.document.output('arraybuffer') as ArrayBuffer)
    expect(pdfText).toContain('Casa do Piso')
    expect(pdfText).toContain('PAGAMENTOS')
  })
})
