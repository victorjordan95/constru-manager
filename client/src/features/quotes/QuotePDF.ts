import jsPDF from 'jspdf';
import type { QuotePdfInput, QuotePdfOrganization } from './pdfTypes';
import type { QuotePix } from './api';
import { brDate, pixQrDataUrl } from '@/lib/pix';
import { formatQuantity } from '@/lib/quantity';
import { applyCashDiscount } from '@/lib/cashDiscount';

const PDF_ITEM_LINE_HEIGHT = 4.5;

export function getPdfItemLines(doc: jsPDF, label: string, width: number): string[] {
  return doc.splitTextToSize(label, width) as string[];
}

export function getPdfItemRowHeight(lineCount: number): number {
  return Math.max(7, lineCount * PDF_ITEM_LINE_HEIGHT + 2);
}

function fmt(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

async function loadImageDataUrl(url: string): Promise<{ dataUrl: string; format: 'PNG'; width: number; height: number } | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const originalDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    // Render via canvas → always export as PNG (jsPDF has issues with WEBP)
    const { dataUrl, width, height } = await new Promise<{ dataUrl: string; width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/png'), width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = reject;
      img.src = originalDataUrl;
    });

    if (!width || !height) return null;
    return { dataUrl, format: 'PNG', width, height };
  } catch {
    return null;
  }
}

export async function generateQuotePDF(
  quote: QuotePdfInput,
  pix?: QuotePix,
): Promise<void> {
  const version = quote.activeVersion!;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentW = pageW - margin * 2;
  let y = margin;
  const pageBottom = pageH - 28;
  const startNewPage = () => {
    doc.addPage();
    y = margin;
  };
  const ensureRoom = (height: number) => {
    if (y + height > pageBottom) startNewPage();
  };

  const org = quote.organization;
  const logoUrl = org?.logoUrl ?? null;

  // ── Header: logo + dados da empresa ─────────────────────────────────────────
  const logoMaxH = 22;
  const logoMaxW = 55;

  if (logoUrl) {
    const imgData = await loadImageDataUrl(logoUrl);
    if (imgData) {
      const ratio = imgData.width / imgData.height;
      let logoW = logoMaxW;
      let logoH = logoW / ratio;
      if (logoH > logoMaxH) {
        logoH = logoMaxH;
        logoW = logoH * ratio;
      }
      doc.addImage(imgData.dataUrl, imgData.format, margin, y, logoW, logoH);

      // Dados da empresa à direita do logo
      if (org) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(30, 58, 95);
        doc.text(org.name, pageW - margin, y + 5, { align: 'right' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(80);
        let oy = y + 10;
        if (org.address) { doc.text(org.address, pageW - margin, oy, { align: 'right' }); oy += 4.5; }
        if (org.email) { doc.text(`E-mail: ${org.email}`, pageW - margin, oy, { align: 'right' }); oy += 4.5; }
        if (org.phone) { doc.text(`Tel.: ${org.phone}`, pageW - margin, oy, { align: 'right' }); }
      }

      y += Math.max(logoH, 22) + 4;
    } else {
      y += orgNameFallback(doc, org, margin, pageW, y);
    }
  } else {
    y += orgNameFallback(doc, org, margin, pageW, y);
  }

  // ── Linha divisória ──────────────────────────────────────────────────────────
  doc.setDrawColor(30, 58, 95);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageW - margin, y);
  y += 7;

  // ── Metadados do orçamento + cliente ────────────────────────────────────────
  const today = new Date().toLocaleDateString('pt-BR');
  const quoteDate = new Date(quote.createdAt).toLocaleDateString('pt-BR');

  // Número do orçamento (canto direito)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 58, 95);
  doc.text(`ORÇAMENTO Nº: ${quote.quoteNumber}`, pageW - margin, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(60);
  doc.text(`Data: ${quoteDate}`, margin, y);
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(60);
  doc.text('Cliente: ', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(quote.client.name, margin + 18, y);
  y += 5.5;

  if (quote.validUntil) {
    const validDate = new Date(quote.validUntil).toLocaleDateString('pt-BR');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(120);
    doc.text(`Válido até: ${validDate}`, margin, y);
    y += 2.5;
  }
  y += 2.5;

  // ── Tabela(s) de itens ───────────────────────────────────────────────────────
  const isMultiSection = (version.sections?.length ?? 0) > 0
  const colWidths = [10, contentW - 10 - 20 - 28 - 28, 20, 28, 28];
  const colX = [
    margin,
    margin + colWidths[0],
    margin + colWidths[0] + colWidths[1],
    margin + colWidths[0] + colWidths[1] + colWidths[2],
    margin + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
  ];

  function drawSectionHeading(title: string) {
    doc.setFillColor(30, 58, 95);
    doc.rect(margin, y - 4, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255);
    doc.text(title.toUpperCase(), pageW / 2, y + 0.5, { align: 'center' });
    y += 8;
  }

  function drawColumnHeader() {
    doc.setFillColor(50, 80, 120);
    doc.rect(margin, y - 4, contentW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255);
    doc.text('ITEM', colX[0] + 2, y);
    doc.text('DESCRIÇÃO DO PRODUTO', colX[1] + 2, y);
    doc.text('QUANT.', colX[2] + 1, y);
    doc.text('VLR UNIT.', colX[3] + 1, y);
    doc.text('TOTAL', colX[4] + 1, y);
    y += 7;
  }

  function getItemLabel(item: typeof version.items[number]): string {
    const itemName = item.product
      ? `${item.product.name}${item.product.unit ? ` (${item.product.unit})` : ''}`
      : item.kit?.name ?? '—';
    return item.kit ? `${itemName} [kit]` : itemName;
  }

  function drawItemRow(item: typeof version.items[number], index: number) {
    const label = getItemLabel(item);
    const lines = getPdfItemLines(doc, label, colWidths[1] - 4);
    const rowHeight = getPdfItemRowHeight(lines.length);
    const baselineY = y + Math.max(0, (rowHeight - 7) / 2);

    if (index % 2 === 1) {
      doc.setFillColor(242, 246, 252);
      doc.rect(margin, y - 4, contentW, rowHeight, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(40);
    doc.text(String(index + 1), colX[0] + 2, baselineY);
    doc.text(lines, colX[1] + 2, y);
    doc.text(formatQuantity(item.quantity), colX[2] + 1, baselineY);
    doc.text(fmt(item.unitPrice), colX[3] + 1, baselineY);
    doc.text(fmt(item.lineTotal), colX[4] + 1, baselineY);

    doc.setDrawColor(210);
    doc.setLineWidth(0.2);
    doc.line(margin, y + rowHeight - 4, pageW - margin, y + rowHeight - 4);
    y += rowHeight;
    return rowHeight;
  }

  if (isMultiSection) {
    for (const section of version.sections) {
      ensureRoom(15);
      drawSectionHeading(section.name);
      drawColumnHeader();

      for (const [index, item] of section.items.entries()) {
        const rowHeight = getPdfItemRowHeight(getPdfItemLines(doc, getItemLabel(item), colWidths[1] - 4).length);
        if (y + rowHeight > pageBottom) {
          startNewPage();
          drawSectionHeading(`${section.name} (continuação)`);
          drawColumnHeader();
        }
        drawItemRow(item, index);
      }

      // Section subtotal row
      ensureRoom(7);
      doc.setFillColor(235, 244, 255);
      doc.rect(margin, y - 4, contentW, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 58, 95);
      const subtotalLabel = section.laborCost > 0
        ? `M.O.: ${fmt(section.laborCost)}  ·  Subtotal`
        : 'Subtotal';
      doc.text(subtotalLabel, colX[3] - 2, y, { align: 'right' });
      doc.text(fmt(section.subtotal), colX[4] + 1, y);
      y += 10;
    }
  } else {
    // Legacy single table
    const tableTitle = quote.serviceType?.toUpperCase() ?? 'ITENS DO ORÇAMENTO';
    ensureRoom(15);
    drawSectionHeading(tableTitle);
    drawColumnHeader();
    for (const [index, item] of version.items.entries()) {
      const rowHeight = getPdfItemRowHeight(getPdfItemLines(doc, getItemLabel(item), colWidths[1] - 4).length);
      if (y + rowHeight > pageBottom) {
        startNewPage();
        drawSectionHeading(`${tableTitle} (continuação)`);
        drawColumnHeader();
      }
      drawItemRow(item, index);
    }
  }

  y += 4;

  // ── Totais ──────────────────────────────────────────────────────────────────
  ensureRoom(65);
  const totalsX = pageW - margin - 85;
  const valX = pageW - margin;

  function totalsRow(label: string, value: string, bold = false) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9);
    doc.setTextColor(bold ? 30 : 80, bold ? 58 : 80, bold ? 95 : 80);
    doc.text(label, totalsX, y);
    doc.text(value, valX, y, { align: 'right' });
    y += bold ? 0 : 5;
  }

  totalsRow('Subtotal:', fmt(version.subtotal));
  if (version.laborCost > 0) totalsRow('Mão de obra:', `+ ${fmt(version.laborCost)}`);
  if (version.discount > 0) totalsRow('Desconto:', `- ${fmt(version.discount)}`);

  doc.setDrawColor(30, 58, 95);
  doc.setLineWidth(0.4);
  doc.line(totalsX, y, valX, y);
  y += 5;
  totalsRow('TOTAL', fmt(version.total), true);
  y += 8;

  // ── Formas de Pagamento ───────────────────────────────────────────────────────
  {
    const boxW = 90;
    const boxX = pageW - margin - boxW;
    const cashPct = quote.cashDiscountPercent ?? 0;
    const total = version.total;

    // Se há venda registrada com parcelamento, mostra os dados reais
    const sale = quote.sale;
    const hasRealInstallments = sale?.paymentType === 'INSTALLMENTS' && (sale.installments?.length ?? 0) > 0;

    doc.setFillColor(30, 58, 95);
    doc.rect(boxX, y - 4, boxW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255);
    doc.text('FORMAS DE PAGAMENTO', pageW - margin - boxW / 2, y, { align: 'center' });
    y += 7;

    // ── À vista (primeiro) ───────────────────────────────────────────────────
    doc.setFillColor(220, 230, 245);
    doc.rect(boxX, y - 4, boxW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 95);
    const aVistaLabel = cashPct > 0 ? `À VISTA (${cashPct}% DESCONTO)` : 'À VISTA';
    doc.text(aVistaLabel, pageW - margin - boxW / 2, y, { align: 'center' });
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(40);
    const aVistaTotal = cashPct > 0 ? applyCashDiscount(total, cashPct) : total;
    doc.text(fmt(aVistaTotal), pageW - margin - boxW / 2, y, { align: 'center' });
    y += 6;

    // ── Parcelado (depois) ───────────────────────────────────────────────────
    doc.setFillColor(220, 230, 245);
    doc.rect(boxX, y - 4, boxW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 58, 95);
    doc.text('PARCELADO', pageW - margin - boxW / 2, y, { align: 'center' });
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(40);
    if (hasRealInstallments && sale) {
      const n = sale.installments.length;
      const installAmt = sale.installments[0]?.amount ?? 0;
      doc.text(`${n}x de ${fmt(installAmt)}`, pageW - margin - boxW / 2, y, { align: 'center' });
      y += 5;
      if (sale.downPayment > 0) {
        doc.text(`Entrada: ${fmt(sale.downPayment)}`, pageW - margin - boxW / 2, y, { align: 'center' });
        y += 5;
      }
    } else {
      const maxInst = quote.maxInstallments ?? 1;
      const instAmt = maxInst > 0 ? Math.ceil(total / maxInst) : total;
      doc.text(`Em até ${maxInst}x de ${fmt(instAmt)}`, pageW - margin - boxW / 2, y, { align: 'center' });
      y += 5;
    }
    y += 3;
  }

  // ── Pagamento via Pix ──────────────────────────────────────────────────────────
  if (pix?.items.length) {
    if (y + 70 > pageH - 30) { doc.addPage(); y = margin }
    doc.setFillColor(30, 58, 95)
    doc.rect(margin, y - 4, contentW, 8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(255)
    doc.text('PAGAMENTO VIA PIX', pageW / 2, y + 0.5, { align: 'center' })
    y += 8

    const first = pix.items[0]
    // QR é opcional: se falhar, o copia e cola abaixo continua valendo.
    await pixQrDataUrl(first.payload).then((qr) => doc.addImage(qr, 'PNG', margin, y, 32, 32)).catch(() => undefined)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(30, 58, 95)
    doc.text(first.label, margin + 38, y + 8)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(40)
    doc.text(fmt(first.remainingAmount), margin + 38, y + 14)
    if (first.dueDate) doc.text(`Vencimento: ${brDate(first.dueDate)}`, margin + 38, y + 20)
    y += 38

    for (const item of pix.items) {
      const payloadLines = doc.splitTextToSize(item.payload, contentW) as string[]
      if (y + 8 + payloadLines.length * 3 > pageH - 30) { doc.addPage(); y = margin }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.setTextColor(30, 58, 95)
      doc.text(`${item.label} · ${fmt(item.remainingAmount)}${item.dueDate ? ` · ${brDate(item.dueDate)}` : ''}`, margin, y)
      y += 4
      doc.setFont('courier', 'normal')
      doc.setFontSize(6.5)
      doc.setTextColor(40)
      for (const line of payloadLines) { doc.text(line, margin, y); y += 3 }
      y += 3
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(110)
    doc.text('Pague pelo app do seu banco. O código já inclui o valor.', margin, y)
    y += 8
  }

  // ── Cláusulas e Condições ──────────────────────────────────────────────────────
  const allClauses = quote.selectedClauses ?? []
  const hasCustomText = Boolean(quote.customClausesText?.trim())

  if (allClauses.length > 0 || hasCustomText) {
    const clauseEstimate = allClauses.reduce((h, sc) => {
      const lines = doc.splitTextToSize(sc.clause.body, contentW)
      return h + 10 + lines.length * 4.5 + 5
    }, 0) + (hasCustomText ? 30 : 0) + 15

    if (y + clauseEstimate > pageH - 30) {
      doc.addPage()
      y = margin
    }

    doc.setFillColor(30, 58, 95)
    doc.rect(margin, y - 4, contentW, 8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(255)
    doc.text('CLÁUSULAS E CONDIÇÕES', pageW / 2, y + 0.5, { align: 'center' })
    y += 12

    for (const sc of allClauses) {
      if (y > pageH - 30) { doc.addPage(); y = margin }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(30, 58, 95)
      doc.text(`${sc.clause.order}. ${sc.clause.title.toUpperCase()}`, margin, y)
      y += 5.5
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(40)
      const bodyLines = doc.splitTextToSize(sc.clause.body, contentW) as string[]
      for (const line of bodyLines) {
        if (y > pageH - 30) { doc.addPage(); y = margin }
        doc.text(line, margin, y)
        y += 4.5
      }
      y += 4
    }

    if (hasCustomText && quote.customClausesText) {
      if (y > pageH - 30) { doc.addPage(); y = margin }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(30, 58, 95)
      doc.text('DISPOSIÇÕES ADICIONAIS', margin, y)
      y += 5.5
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(40)
      const customLines = doc.splitTextToSize(quote.customClausesText, contentW) as string[]
      for (const line of customLines) {
        if (y > pageH - 30) { doc.addPage(); y = margin }
        doc.text(line, margin, y)
        y += 4.5
      }
      y += 4
    }
    y += 4
  }

  // ── Assinaturas ────────────────────────────────────────────────────────────────
  const sigNeeded = 55
  if (y + sigNeeded > pageH - 20) { doc.addPage(); y = margin }
  y += 10

  const sigLineLen = contentW * 0.6
  const sigX = margin + (contentW - sigLineLen) / 2

  // Contratante
  doc.setDrawColor(80)
  doc.setLineWidth(0.5)
  doc.line(sigX, y, sigX + sigLineLen, y)
  y += 5
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(60)
  doc.text('Contratante:', sigX + sigLineLen / 2, y, { align: 'center' })
  y += 4.5
  doc.setFontSize(7.5)
  doc.setTextColor(120)
  doc.text('Data: ____/____/________', sigX + sigLineLen / 2, y, { align: 'center' })
  y += 14

  // Contratada
  doc.setDrawColor(80)
  doc.setLineWidth(0.5)
  doc.line(sigX, y, sigX + sigLineLen, y)
  y += 5
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(60)
  doc.text(`Empresa: ${org?.name ?? 'Cantrus'}`, sigX + sigLineLen / 2, y, { align: 'center' })
  y += 4.5
  doc.setFontSize(7.5)
  doc.setTextColor(120)
  doc.text('Data: ____/____/________', sigX + sigLineLen / 2, y, { align: 'center' })
  y += 6

  // ── Rodapé ───────────────────────────────────────────────────────────────────
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(160);
  doc.setDrawColor(220);
  doc.setLineWidth(0.2);
  doc.line(margin, pageH - 16, pageW - margin, pageH - 16);
  const orgName = org?.name ?? 'Constru Manager';
  doc.text(`${orgName} · Documento gerado em ${today}`, pageW / 2, pageH - 11, { align: 'center' });

  doc.save(`orcamento-${quote.quoteNumber}.pdf`)
}

function orgNameFallback(
  doc: jsPDF,
  org: QuotePdfOrganization | null | undefined,
  margin: number,
  pageW: number,
  y: number,
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(30, 58, 95);
  doc.text(org?.name ?? 'Constru Manager', margin, y + 7);

  if (org) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80);
    let oy = y + 12;
    if (org.address) { doc.text(org.address, pageW - margin, oy, { align: 'right' }); oy += 4.5; }
    if (org.email) { doc.text(`E-mail: ${org.email}`, pageW - margin, oy, { align: 'right' }); oy += 4.5; }
    if (org.phone) { doc.text(`Tel.: ${org.phone}`, pageW - margin, oy, { align: 'right' }); }
  }

  return 22;
}
