import jsPDF from 'jspdf'
import { config } from '@/config/env'
import type { WorkDetail } from './types'
import type { CostData } from './costs.types'
import { formatPropertyType } from './works.utils'
import { formatWorkDate, formatWorkFileCategory, formatWorkFileSize, formatWorkStageStatus, formatWorkStatus } from './works.utils'

const PAGE_MARGIN = 18
const PAGE_BOTTOM = 22
const BODY_LINE_HEIGHT = 4.5
const BRAND = { red: 30, green: 58, blue: 95 }
const LINK = { red: 21, green: 101, blue: 192 }

// Link permanente: a rota pública redireciona para uma URL assinada nova a cada acesso.
function workFileLink(shareToken: string): string {
  return `${config.apiBaseUrl}/public/work-files/${encodeURIComponent(shareToken)}`
}

export interface WorkReportPdf {
  document: jsPDF
  filename: string
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
}

function normalizeFilename(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

function historyActionLabel(action: string): string {
  const labels: Record<string, string> = {
    WORK_CREATED: 'Obra criada',
    WORK_UPDATED: 'Dados da obra atualizados',
    WORK_STAGE_CREATED: 'Etapa criada',
    WORK_STAGE_UPDATED: 'Etapa atualizada',
    WORK_STAGE_COMPLETED: 'Etapa concluída',
    WORK_STAGE_DELETED: 'Etapa removida',
    WORK_STAGES_REORDERED: 'Etapas reordenadas',
    WORK_TEMPLATE_APPLIED: 'Modelo aplicado',
    WORK_NOTE_CREATED: 'Observação registrada',
    WORK_FILE_UPLOADED: 'Arquivo enviado',
    WORK_FILE_DELETED: 'Arquivo removido',
    WORK_DIARY_CREATED: 'Registro de diário criado',
  }
  return labels[action] ?? action
}

export function createWorkReportPdf(work: WorkDetail, financial?: CostData): WorkReportPdf {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - PAGE_MARGIN * 2
  let y = PAGE_MARGIN

  const addPage = () => {
    doc.addPage()
    y = PAGE_MARGIN
  }

  const ensureRoom = (height: number) => {
    if (y + height > pageHeight - PAGE_BOTTOM) addPage()
  }

  const setBody = () => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(50, 50, 50)
  }

  const writeLines = (value: string, x: number, width: number, lineHeight = BODY_LINE_HEIGHT) => {
    const lines = doc.splitTextToSize(value || '—', width) as string[]
    for (const line of lines) {
      ensureRoom(lineHeight)
      doc.text(line, x, y)
      y += lineHeight
    }
    return lines.length
  }

  const drawSectionTitle = (title: string) => {
    ensureRoom(12)
    doc.setFillColor(BRAND.red, BRAND.green, BRAND.blue)
    doc.rect(PAGE_MARGIN, y - 4, contentWidth, 8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(255, 255, 255)
    doc.text(title, pageWidth / 2, y + 0.5, { align: 'center' })
    y += 11
  }

  const drawEmpty = (message: string) => {
    setBody()
    doc.setTextColor(105, 105, 105)
    doc.text(message, PAGE_MARGIN, y)
    y += 7
  }

  // Texto azul sublinhado com área clicável, para abrir o arquivo direto do PDF.
  const drawLinkedLines = (lines: string[], x: number, startY: number, url: string) => {
    doc.setTextColor(LINK.red, LINK.green, LINK.blue)
    doc.setDrawColor(LINK.red, LINK.green, LINK.blue)
    doc.setLineWidth(0.2)
    lines.forEach((line, index) => {
      const lineY = startY + index * BODY_LINE_HEIGHT
      doc.textWithLink(line, x, lineY, { url })
      doc.line(x, lineY + 0.8, x + doc.getTextWidth(line), lineY + 0.8)
    })
  }

  const drawSummary = () => {
    drawSectionTitle('RESUMO DA EXECUÇÃO')
    const rows: Array<[string, string]> = [
      ['Status', formatWorkStatus(work.status)],
      ['Progresso', `${work.progress}% concluído`],
      ['Código', work.code],
      ['Contrato', work.total === null ? 'Não vinculado' : formatCurrency(work.total)],
      ['Recebido', work.saleId ? formatCurrency(work.paidAmount) : 'Sem contrato vinculado'],
      ['Tipo de imóvel', formatPropertyType(work.propertyType)],
      ['Metragem', work.areaM2 ? `${work.areaM2.toLocaleString('pt-BR')} m²` : 'Não informada'],
      ['Responsável', work.responsibleUser?.email ?? 'Não definido'],
      ['Endereço', work.address ?? 'Não definido'],
      ['Início planejado', formatWorkDate(work.plannedStartAt)],
      ['Fim planejado', formatWorkDate(work.plannedEndAt)],
    ]
    const gap = 9
    const columnWidth = (contentWidth - gap) / 2
    for (let index = 0; index < rows.length; index += 2) {
      const left = rows[index]
      const right = rows[index + 1]
      const leftLines = doc.splitTextToSize(left[1], columnWidth - 2) as string[]
      const rightLines = right ? doc.splitTextToSize(right[1], columnWidth - 2) as string[] : []
      const rowHeight = Math.max(leftLines.length, rightLines.length) * BODY_LINE_HEIGHT + 8
      ensureRoom(rowHeight)
      const columns = [
        [PAGE_MARGIN, left, leftLines],
        [PAGE_MARGIN + columnWidth + gap, right, rightLines],
      ] as const
      for (const [x, row, lines] of columns) {
        if (!row) continue
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.setTextColor(105, 105, 105)
        doc.text(row[0].toUpperCase(), x, y)
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(35, 35, 35)
        doc.text(lines, x, y + 5)
      }
      doc.setDrawColor(220, 220, 220)
      doc.setLineWidth(0.2)
      doc.line(PAGE_MARGIN, y + rowHeight - 2, pageWidth - PAGE_MARGIN, y + rowHeight - 2)
      y += rowHeight
    }
    y += 3
  }

  const drawStages = () => {
    drawSectionTitle('CRONOGRAMA')
    if (work.stages.length === 0) {
      drawEmpty('Nenhuma etapa registrada.')
      return
    }
    for (const [index, stage] of work.stages.entries()) {
      const stageLines = doc.splitTextToSize(stage.name, contentWidth * 0.54) as string[]
      const detail = `${formatWorkStageStatus(stage.status)} · ${stage.dueDate ? `Prazo: ${formatWorkDate(stage.dueDate)}` : 'Sem prazo'}${stage.overdue ? ' · Atrasada' : ''}`
      const detailLines = doc.splitTextToSize(detail, contentWidth * 0.36) as string[]
      const rowHeight = Math.max(stageLines.length, detailLines.length) * BODY_LINE_HEIGHT + 5
      ensureRoom(rowHeight)
      if (index % 2 === 1) {
        doc.setFillColor(245, 247, 250)
        doc.rect(PAGE_MARGIN, y - 4, contentWidth, rowHeight, 'F')
      }
      setBody()
      doc.setFont('helvetica', 'bold')
      doc.text(`${index + 1}.`, PAGE_MARGIN + 2, y)
      doc.text(stageLines, PAGE_MARGIN + 10, y)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(stage.overdue ? 150 : 85, stage.overdue ? 45 : 85, stage.overdue ? 45 : 85)
      doc.text(detailLines, pageWidth - PAGE_MARGIN - contentWidth * 0.36, y)
      y += rowHeight
    }
    y += 3
  }

  const drawFinancial = () => {
    if (!financial) return
    drawSectionTitle('FECHAMENTO FINANCEIRO')
    const latestClosure = financial.financialClosures.find(closure => !closure.reopenedAt)
    if (latestClosure) {
      setBody()
      doc.setTextColor(85, 85, 85)
      doc.text(`Fotografia financeira preservada em ${formatWorkDate(latestClosure.createdAt)} · orçamento-base ${formatCurrency(latestClosure.snapshot.baselineBudget)}`, PAGE_MARGIN, y)
      y += 7
    }
    const summaryRows: Array<[string, string]> = [
      ['Total apurado', formatCurrency(financial.summary.recorded)],
      ['Pago', formatCurrency(financial.summary.paid)],
      ['Pendente', formatCurrency(financial.summary.committed)],
      ['Cancelado', formatCurrency(financial.summary.cancelled)],
      ['Orçamento', financial.summary.budget ? formatCurrency(financial.summary.budget) : 'Sem orçamento'],
      ['Diferença do orçamento', financial.summary.budget ? formatCurrency(financial.summary.budget - financial.summary.recorded) : 'Sem orçamento'],
    ]
    const summaryWidth = (contentWidth - 9) / 2
    for (let index = 0; index < summaryRows.length; index += 2) {
      const left = summaryRows[index]
      const right = summaryRows[index + 1]
      const leftLines = doc.splitTextToSize(left[1], summaryWidth - 2) as string[]
      const rightLines = right ? doc.splitTextToSize(right[1], summaryWidth - 2) as string[] : []
      const rowHeight = Math.max(leftLines.length, rightLines.length) * BODY_LINE_HEIGHT + 8
      ensureRoom(rowHeight)
      for (const [x, row, lines] of [[PAGE_MARGIN, left, leftLines], [PAGE_MARGIN + summaryWidth + 9, right, rightLines]] as const) {
        if (!row) continue
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(105, 105, 105); doc.text(row[0].toUpperCase(), x, y)
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(35, 35, 35); doc.text(lines, x, y + 5)
      }
      y += rowHeight
    }
    y += 2
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(35, 35, 35); doc.text('LANÇAMENTOS', PAGE_MARGIN, y); y += 6
    if (!financial.costs.length) { setBody(); doc.text('Nenhum gasto lançado.', PAGE_MARGIN, y); y += 7; return }
    for (const cost of financial.costs) {
      const status = cost.status === 'PAID' ? 'Pago' : cost.status === 'COMMITTED' ? 'Pendente' : 'Cancelado'
      const supplier = cost.supplierName ? ` · ${cost.supplierName}` : ''
      const composition = cost.quantity ? ` · ${Number(cost.quantity).toLocaleString('pt-BR')} ${cost.unit ?? 'un.'}${cost.unitAmount ? ` x ${formatCurrency(cost.unitAmount)}` : ''}` : ''
      const detail = `${cost.category} · ${status}${supplier}${composition}${cost.stageId ? '' : ' · Sem etapa'}${cost.incurredAt ? ` · gasto em ${formatWorkDate(cost.incurredAt)}` : ''}${cost.dueDate ? ` · vence ${formatWorkDate(cost.dueDate)}` : ''}${cost.receiptFileId ? ' · comprovante anexado' : ''}`
      const nameLines = doc.splitTextToSize(`${cost.description} · ${formatCurrency(cost.amount)}`, contentWidth * 0.58) as string[]
      const detailLines = doc.splitTextToSize(detail, contentWidth * 0.38) as string[]
      const rowHeight = Math.max(nameLines.length, detailLines.length) * BODY_LINE_HEIGHT + 5
      ensureRoom(rowHeight); setBody(); doc.setFont('helvetica', 'bold'); doc.text(nameLines, PAGE_MARGIN + 2, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.8); doc.setTextColor(85, 85, 85); doc.text(detailLines, pageWidth - PAGE_MARGIN - contentWidth * 0.38, y); y += rowHeight
      if (cost.payments.length) {
        ensureRoom(8 + cost.payments.length * BODY_LINE_HEIGHT)
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(85, 85, 85); doc.text('PAGAMENTOS', PAGE_MARGIN + 7, y); y += BODY_LINE_HEIGHT
        for (const payment of cost.payments) {
          doc.setFont('helvetica', 'normal'); doc.text(`${formatWorkDate(payment.paidAt)} · ${formatCurrency(payment.amount)}`, PAGE_MARGIN + 7, y); y += BODY_LINE_HEIGHT
        }
      }
    }
    y += 3
  }

  const drawDiary = () => {
    drawSectionTitle('DIÁRIO DA OBRA')
    if (work.diaryEntries.length === 0) {
      drawEmpty('Nenhum registro no diário.')
      return
    }
    for (const entry of work.diaryEntries) {
      ensureRoom(15)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(BRAND.red, BRAND.green, BRAND.blue)
      doc.text(formatWorkDate(entry.happenedAt), PAGE_MARGIN, y)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(95, 95, 95)
      doc.text(entry.authorUser?.email ?? 'Usuário removido', pageWidth - PAGE_MARGIN, y, { align: 'right' })
      y += 5
      setBody()
      writeLines(entry.body, PAGE_MARGIN, contentWidth)
      if (entry.files.length > 0) {
        doc.setFontSize(7.8)
        doc.setTextColor(95, 95, 95)
        doc.text('Fotos:', PAGE_MARGIN, y)
        y += BODY_LINE_HEIGHT
        for (const file of entry.files) {
          const photoLines = doc.splitTextToSize(file.originalName, contentWidth - 4) as string[]
          ensureRoom(photoLines.length * BODY_LINE_HEIGHT)
          if (file.shareToken) {
            drawLinkedLines(photoLines, PAGE_MARGIN + 4, y, workFileLink(file.shareToken))
          } else {
            doc.text(photoLines, PAGE_MARGIN + 4, y)
          }
          y += photoLines.length * BODY_LINE_HEIGHT
        }
        doc.setTextColor(95, 95, 95)
      }
      y += 3
    }
  }

  const drawNotes = () => {
    drawSectionTitle('OBSERVAÇÕES')
    if (work.notes.length === 0) {
      drawEmpty('Nenhuma observação registrada.')
      return
    }
    for (const note of work.notes) {
      ensureRoom(13)
      setBody()
      writeLines(note.body, PAGE_MARGIN, contentWidth)
      doc.setFontSize(7.8)
      doc.setTextColor(105, 105, 105)
      doc.text(`${note.authorUser?.email ?? 'Usuário removido'} · ${formatWorkDate(note.createdAt)}`, PAGE_MARGIN, y)
      y += 7
    }
  }

  const drawFiles = () => {
    drawSectionTitle('ARQUIVOS E EVIDÊNCIAS')
    if (work.files.length === 0) {
      drawEmpty('Nenhum arquivo anexado.')
      return
    }
    for (const [index, file] of work.files.entries()) {
      const description = file.description ? ` · ${file.description}` : ''
      const nameLines = doc.splitTextToSize(`${file.originalName}${description}`, contentWidth - 44) as string[]
      const rowHeight = nameLines.length * BODY_LINE_HEIGHT + 6
      ensureRoom(rowHeight)
      if (index % 2 === 1) {
        doc.setFillColor(245, 247, 250)
        doc.rect(PAGE_MARGIN, y - 4, contentWidth, rowHeight, 'F')
      }
      setBody()
      doc.setFont('helvetica', 'bold')
      if (file.shareToken) {
        drawLinkedLines(nameLines, PAGE_MARGIN + 2, y, workFileLink(file.shareToken))
      } else {
        doc.text(nameLines, PAGE_MARGIN + 2, y)
      }
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.8)
      doc.setTextColor(95, 95, 95)
      doc.text(formatWorkFileCategory(file.category), pageWidth - PAGE_MARGIN - 40, y)
      doc.text(`${formatWorkFileSize(file.sizeBytes)} · ${formatWorkDate(file.createdAt)}`, pageWidth - PAGE_MARGIN, y + BODY_LINE_HEIGHT, { align: 'right' })
      y += rowHeight
    }
    y += 3
  }

  const drawHistory = () => {
    drawSectionTitle('HISTÓRICO')
    if (work.history.length === 0) {
      drawEmpty('Nenhuma alteração registrada.')
      return
    }
    for (const event of work.history) {
      ensureRoom(10)
      setBody()
      doc.setFont('helvetica', 'bold')
      doc.text(historyActionLabel(event.action), PAGE_MARGIN, y)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(105, 105, 105)
      doc.text(`${event.actorUser?.email ?? 'Usuário removido'} · ${formatWorkDate(event.createdAt)}`, pageWidth - PAGE_MARGIN, y, { align: 'right' })
      y += 7
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(BRAND.red, BRAND.green, BRAND.blue)
  doc.text('RELATÓRIO DA OBRA', PAGE_MARGIN, y)
  y += 8
  doc.setFontSize(13)
  doc.setTextColor(35, 35, 35)
  writeLines(work.name, PAGE_MARGIN, contentWidth)
  setBody()
  doc.setTextColor(85, 85, 85)
  doc.text(`${work.code} · ${work.clientName}${work.quoteNumber !== null ? ` · orçamento #${work.quoteNumber}` : ''}`, PAGE_MARGIN, y)
  doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')}`, pageWidth - PAGE_MARGIN, y, { align: 'right' })
  y += 8
  doc.setDrawColor(BRAND.red, BRAND.green, BRAND.blue)
  doc.setLineWidth(0.5)
  doc.line(PAGE_MARGIN, y, pageWidth - PAGE_MARGIN, y)
  y += 7

  drawSummary()
  drawFinancial()
  if (work.description) {
    drawSectionTitle('CARACTERÍSTICAS DA OBRA')
    setBody()
    writeLines(work.description, PAGE_MARGIN, contentWidth)
    y += 6
  }
  drawStages()
  drawDiary()
  drawNotes()
  drawFiles()
  drawHistory()

  const totalPages = doc.getNumberOfPages()
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(120, 120, 120)
    doc.text(`Cantrus · Página ${page} de ${totalPages}`, pageWidth - PAGE_MARGIN, pageHeight - 9, { align: 'right' })
  }

  const slug = normalizeFilename(work.name)
  return { document: doc, filename: `relatorio-obra-${slug || 'obra'}.pdf` }
}
