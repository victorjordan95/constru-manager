import { useSearch } from '@tanstack/react-router'
import { validateSourceSearch } from '@/features/pending/source-search'
import { ReceivableSource } from './ReceivableSource'
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useFinanceSummary, useUpdateOpeningBalance, usePayExpenseLog, useOverdueInstallments, useReceivables } from './hooks';
import type { Receivable } from './types';
import { formatCurrency } from '@/lib/format';
import { CashFlowChart } from './CashFlowChart';
import { PageLoading } from '@/components/PageLoading';
import { PrintButton } from '@/components/PrintButton';
import { useConfirm } from '@/components/useConfirm';
import { ReceivePaymentModal } from './ReceivePaymentModal';
import { PixDialog, type PixDialogData } from '@/components/PixDialog';
import { getReceivablePix } from './api';
import { useCurrentOrganization } from '@/features/organizations/hooks';
import { useToast } from '@/stores/toastStore';

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const STATUS_COLOR: Record<string, string> = {
  PENDING: 'var(--color-warning, #f59e0b)',
  PAID: 'var(--color-success, #16a34a)',
  OVERDUE: 'var(--color-danger, #dc2626)',
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pendente',
  PAID: 'Pago',
  OVERDUE: 'Vencido',
};

export function FinanceDashboardPage() {
  const { receivableId, returnTo } = useSearch({ strict: false }) as ReturnType<typeof validateSourceSearch>
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const [payingExpenseLogId, setPayingExpenseLogId] = useState<string | null>(null);
  const [receivableStatus, setReceivableStatus] = useState<'OPEN' | 'PAID' | 'OVERDUE' | 'ALL'>('OPEN');
  const [clientFilter, setClientFilter] = useState('');
  const [receivableFrom, setReceivableFrom] = useState('');
  const [receivableTo, setReceivableTo] = useState('');
  const [selectedReceivable, setSelectedReceivable] = useState<Receivable | null>(null);

  const [pixDialog, setPixDialog] = useState<PixDialogData | null>(null);
  const [pixLoadingId, setPixLoadingId] = useState<string | null>(null);
  const { data: currentOrg } = useCurrentOrganization();
  const toast = useToast();
  const pixConfigured = Boolean(currentOrg?.pixKey);

  const { data, isLoading, error } = useFinanceSummary(month, year);
  const updateBalanceMutation = useUpdateOpeningBalance();
  const payExpenseLogMutation = usePayExpenseLog();
  const { data: overdueData } = useOverdueInstallments();
  const { data: receivablesData, isLoading: receivablesLoading, error: receivablesError } = useReceivables(receivableStatus, {
    from: receivableFrom || undefined,
    to: receivableTo || undefined,
    clientName: clientFilter.trim() || undefined,
  });
  const { confirm, modal } = useConfirm();

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  }

  function nextMonth() {
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  }

  async function handleSaveBalance() {
    // balanceInput is in BRL (e.g. "5000.00"); server stores cents so multiply by 100
    const value = Math.round(parseFloat(balanceInput) * 100);
    if (isNaN(value) || value < 0) return;
    try {
      await updateBalanceMutation.mutateAsync(value);
      setEditingBalance(false);
    } catch {
      // mutation error is surfaced via updateBalanceMutation.error if needed
    }
  }

  function openReceivablePayment(id: string) {
    const target = receivablesData?.find((row) => row.id === id) ?? (() => {
      const installment = data?.installments.find((row) => row.id === id);
      if (!installment) return null;
      return {
        id: installment.id,
        kind: 'INSTALLMENT' as const,
        saleId: '',
        quoteId: installment.quoteId,
        clientId: '',
        clientName: installment.clientName,
        amount: installment.amount,
        paidAmount: installment.paidAmount,
        remainingAmount: installment.remainingAmount,
        dueDate: installment.dueDate,
        status: installment.status,
      };
    })();
    if (target && target.remainingAmount > 0) setSelectedReceivable(target);
  }

  async function openReceivablePix(row: Receivable) {
    setPixLoadingId(row.id);
    try {
      const pix = await getReceivablePix(row.kind === 'SALE' ? 'sale' : 'installment', row.id);
      setPixDialog({ payload: pix.payload, label: `${pix.label} · ${pix.clientName}`, amount: pix.remainingAmount, dueDate: pix.dueDate, companyName: pix.merchantName });
    } catch {
      toast.error('Não foi possível gerar o Pix');
    } finally {
      setPixLoadingId(null);
    }
  }

  async function handlePayExpenseLog(id: string) {
    const ok = await confirm({
      title: 'Registrar pagamento',
      message: 'Você deseja mesmo marcar esta despesa como paga?',
      confirmLabel: 'Marcar como paga',
    });
    if (!ok) return;
    setPayingExpenseLogId(id);
    try {
      await payExpenseLogMutation.mutateAsync(id);
    } finally {
      setPayingExpenseLogId(null);
    }
  }

  if (isLoading) return <PageLoading />;
  if (error || !data) return <p style={{ color: 'var(--color-danger)' }}>Erro ao carregar dados financeiros.</p>;

  const cardBase: CSSProperties = {
    background: 'var(--color-surface)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 8,
    padding: 'var(--space-3)',
  };

  const btnStyle: CSSProperties = {
    border: 'none',
    borderRadius: 4,
    cursor: 'pointer',
    padding: '4px 10px',
    fontSize: '0.8rem',
    fontWeight: 600,
  };

  const netProfit = data.metrics.estimatedProfit;
  const visibleReceivables = receivablesData;

  return (
    <div>
      {modal}
      <ReceivePaymentModal target={selectedReceivable} onClose={() => setSelectedReceivable(null)} />
      <PixDialog pix={pixDialog} onClose={() => setPixDialog(null)} />
      {receivableId && <ReceivableSource id={receivableId} returnTo={returnTo} onReceive={setSelectedReceivable} />}
      {/* Header + Month selector */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h1 style={{ fontSize: '1.5rem' }}>Financeiro</h1>
          <PrintButton className="page-actions" label="Baixar / imprimir" style={{ padding: '7px 10px', border: '1px solid var(--color-neutral-300)', borderRadius: 6, background: 'var(--color-surface)', color: 'var(--color-primary)', fontWeight: 600 }} />
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 0,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-neutral-300)',
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          <button
            onClick={prevMonth}
            style={{
              background: 'transparent',
              border: 'none',
              borderRight: '1px solid var(--color-neutral-300)',
              cursor: 'pointer',
              padding: '10px 18px',
              fontSize: '1rem',
              color: 'var(--color-primary)',
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            ‹
          </button>
          <span style={{ fontWeight: 700, fontSize: '1rem', minWidth: 0, textAlign: 'center', padding: '10px 8px', color: 'var(--color-neutral-900)' }}>
            {MONTH_NAMES[month - 1]} {year}
          </span>
          <button
            onClick={nextMonth}
            style={{
              background: 'transparent',
              border: 'none',
              borderLeft: '1px solid var(--color-neutral-300)',
              cursor: 'pointer',
              padding: '10px 18px',
              fontSize: '1rem',
              color: 'var(--color-primary)',
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            ›
          </button>
        </div>
      </div>

      {/* Overdue installments */}
      {overdueData && overdueData.length > 0 && (
        <div
          style={{
            background: 'var(--color-danger-bg, #fef2f2)',
            border: '1px solid var(--color-danger, #dc2626)',
            borderRadius: 8,
            padding: 'var(--space-2) var(--space-3)',
            marginBottom: 'var(--space-3)',
          }}
        >
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-danger)', marginBottom: 'var(--space-2)' }}>
            ⚠ Inadimplência — {overdueData.length} parcela{overdueData.length > 1 ? 's' : ''} vencida{overdueData.length > 1 ? 's' : ''}
          </h2>
          <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'rgba(220,38,38,0.08)', textAlign: 'left' }}>
                {['Cliente', 'Vencimento', 'Dias em atraso', 'Valor', 'Ação'].map((h) => (
                  <th key={h} className={h === 'Ação' ? 'no-print' : undefined} style={{ padding: '6px 10px', color: 'var(--color-danger)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overdueData.map((inst, i) => (
                <tr
                  key={inst.id}
                  style={{
                    borderTop: '1px solid rgba(220,38,38,0.15)',
                    background: i % 2 === 1 ? 'rgba(220,38,38,0.04)' : 'transparent',
                  }}
                >
                  <td data-label="Cliente" data-mobile-title style={{ padding: '6px 10px' }}>{inst.clientName}</td>
                  <td data-label="Vencimento" data-mobile-summary style={{ padding: '6px 10px' }}>{new Date(inst.dueDate + 'T12:00:00').toLocaleDateString('pt-BR')}</td>
                  <td data-label="Dias em atraso" style={{ padding: '6px 10px', color: 'var(--color-danger)', fontWeight: 600 }}>
                    {inst.daysOverdue} dia{inst.daysOverdue !== 1 ? 's' : ''}
                  </td>
                  <td data-label="Valor" data-mobile-summary style={{ padding: '6px 10px', fontWeight: 600 }}>{formatCurrency(inst.amount)}</td>
                  <td data-label="Ação" className="responsive-table__actions no-print" style={{ padding: '6px 10px' }}>
                    <button
                      onClick={() => openReceivablePayment(inst.id)}
                      style={{
                        ...btnStyle,
                        background: 'var(--color-primary)',
                        color: 'var(--color-surface)',
                      }}
                    >
                      Registrar recebimento
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Balance card */}
      <div
        style={{
          ...cardBase,
          marginBottom: 'var(--space-3)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-neutral-600)', marginBottom: 4 }}>Saldo em Caixa</p>
          <p style={{ fontSize: '1.75rem', fontWeight: 700 }}>{formatCurrency(data.balance)}</p>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>
            Saldo inicial: {formatCurrency(data.openingBalance)}
          </p>
        </div>
        {editingBalance ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="number"
              step="0.01"
              min="0"
              value={balanceInput}
              onChange={(e) => setBalanceInput(e.target.value)}
              onFocus={(e) => e.target.select()}
              style={{
                padding: '6px 8px',
                border: '1px solid var(--color-neutral-300)',
                borderRadius: 4,
                width: 140,
              }}
              placeholder="Ex: 5000.00"
            />
            <button
              onClick={() => void handleSaveBalance()}
              disabled={updateBalanceMutation.isPending}
              style={{ ...btnStyle, background: 'var(--color-primary)', color: 'var(--color-surface)' }}
            >
              {updateBalanceMutation.isPending ? 'Salvando...' : 'Salvar'}
            </button>
            <button
              onClick={() => setEditingBalance(false)}
              style={{ ...btnStyle, background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)' }}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            onClick={() => {
              setBalanceInput((data.openingBalance / 100).toFixed(2));
              setEditingBalance(true);
            }}
            style={{ ...btnStyle, background: 'var(--color-neutral-200)', color: 'var(--color-neutral-900)' }}
          >
            Editar saldo inicial
          </button>
        )}
      </div>

      {/* Summary cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-4)',
        }}
      >
        <div style={cardBase}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-neutral-600)', marginBottom: 4 }}>Vendido no período</p>
          <p style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--color-success, #16a34a)' }}>
            {formatCurrency(data.metrics.sold)}
          </p>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>Vendas convertidas em caixa comercial</p>
        </div>
        <div style={cardBase}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-neutral-600)', marginBottom: 4 }}>Recebido no período</p>
          <p style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--color-success, #16a34a)' }}>
            {formatCurrency(data.metrics.received)}
          </p>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>Lançamentos reais de recebimento</p>
        </div>
        <div style={cardBase}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-neutral-600)', marginBottom: 4 }}>A receber</p>
          <p
            style={{
              fontSize: '1.4rem',
              fontWeight: 700,
              color: 'var(--color-primary)',
            }}
          >
            {formatCurrency(data.metrics.toReceive)}
          </p>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>Saldo aberto de todas as vendas</p>
        </div>
        <div style={cardBase}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-neutral-600)', marginBottom: 4 }}>Vencido</p>
          <p style={{ fontSize: '1.4rem', fontWeight: 700, color: data.metrics.overdue > 0 ? 'var(--color-danger)' : 'var(--color-success, #16a34a)' }}>
            {formatCurrency(data.metrics.overdue)}
          </p>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>Parcelas abertas após o vencimento</p>
        </div>
        <div style={cardBase}>
          <p style={{ fontSize: '0.8rem', color: 'var(--color-neutral-600)', marginBottom: 4 }}>Lucro estimado</p>
          <p style={{ fontSize: '1.4rem', fontWeight: 700, color: netProfit >= 0 ? 'var(--color-success, #16a34a)' : 'var(--color-danger)' }}>
            {formatCurrency(netProfit)}
          </p>
          <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-500)' }}>Vendido − despesas previstas</p>
        </div>
      </div>

      <CashFlowChart />

      {/* Receivables ledger */}
      <section style={{ ...cardBase, marginBottom: 'var(--space-4)', padding: 0, overflow: 'hidden' }} aria-labelledby="receivables-title">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: 'var(--space-3)' }}>
          <div>
            <p style={{ margin: '0 0 4px', color: 'var(--color-primary)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Controle de recebimentos</p>
            <h2 id="receivables-title" style={{ margin: 0, fontSize: '1.15rem' }}>Contas a receber</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <label style={filterLabelStyle}>
              Cliente
              <input value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} placeholder="Buscar cliente" style={{ ...inputSelectStyle, width: 150 }} />
            </label>
            <label style={filterLabelStyle}>
              De
              <input type="date" value={receivableFrom} onChange={(event) => setReceivableFrom(event.target.value)} style={inputSelectStyle} />
            </label>
            <label style={filterLabelStyle}>
              Até
              <input type="date" value={receivableTo} onChange={(event) => setReceivableTo(event.target.value)} style={inputSelectStyle} />
            </label>
            <label style={filterLabelStyle}>
              Situação
              <select value={receivableStatus} onChange={(event) => setReceivableStatus(event.target.value as typeof receivableStatus)} style={inputSelectStyle}>
                <option value="OPEN">Em aberto</option>
                <option value="OVERDUE">Vencidos</option>
                <option value="PAID">Pagos</option>
                <option value="ALL">Todos</option>
              </select>
            </label>
          </div>
        </div>
        {receivablesLoading ? (
          <p style={{ margin: '0 var(--space-3) var(--space-3)', color: 'var(--color-neutral-600)' }}>Carregando recebíveis...</p>
        ) : receivablesError ? (
          <p role="alert" style={{ margin: '0 var(--space-3) var(--space-3)', color: 'var(--color-danger)' }}>Não foi possível carregar os recebíveis. Tente novamente.</p>
        ) : !visibleReceivables || visibleReceivables.length === 0 ? (
          <p style={{ margin: '0 var(--space-3) var(--space-3)', color: 'var(--color-neutral-600)' }}>Nenhum recebível nesta situação.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
                  {['Cliente', 'Saldo restante', 'Vencimento', 'Situação', 'Total', 'Ação'].map((heading) => (
                    <th key={heading} className={heading === 'Ação' ? 'no-print' : undefined} style={{ padding: '9px 12px', fontSize: '0.8rem', color: 'var(--color-primary)', whiteSpace: 'nowrap' }}>{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleReceivables.map((row, index) => (
                  <tr key={`${row.kind}-${row.id}`} style={{ borderTop: '1px solid var(--color-neutral-200)', background: index % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                    <td data-label="Cliente" data-mobile-title style={{ padding: '9px 12px', fontWeight: 600 }}>{row.clientName}</td>
                    <td data-label="Saldo restante" data-mobile-summary style={{ padding: '9px 12px', color: row.status === 'OVERDUE' ? 'var(--color-danger)' : 'var(--color-primary)', fontWeight: 800 }}>{formatCurrency(row.remainingAmount)}</td>
                    <td data-label="Vencimento" style={{ padding: '9px 12px' }}>{row.dueDate ? row.dueDate : '—'}</td>
                    <td data-label="Situação" data-mobile-summary style={{ padding: '9px 12px' }}><span style={{ color: STATUS_COLOR[row.status], fontWeight: 700 }}>{STATUS_LABEL[row.status]}</span></td>
                    <td data-label="Total" style={{ padding: '9px 12px' }}>{formatCurrency(row.amount)}</td>
                    <td data-label="Ação" className="responsive-table__actions no-print" style={{ padding: '9px 12px' }}>
                      {row.status !== 'PAID' && <button type="button" onClick={() => setSelectedReceivable(row)} style={{ ...btnStyle, background: 'var(--color-primary)', color: 'var(--color-surface)' }}>Registrar recebimento</button>}
                      {row.remainingAmount > 0 && <button type="button" disabled={!pixConfigured || pixLoadingId === row.id} title={pixConfigured ? undefined : 'Cadastre a chave Pix em Configurações'} onClick={() => void openReceivablePix(row)} style={{ ...btnStyle, marginLeft: 6, background: 'var(--color-neutral-100)', color: 'var(--color-primary)', border: '1px solid var(--color-primary)', opacity: pixConfigured ? 1 : 0.5, cursor: pixConfigured ? 'pointer' : 'not-allowed' }}>{pixLoadingId === row.id ? 'Gerando…' : 'Pix'}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Installments table */}
      <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-2)' }}>Parcelas do Mês</h2>
      {data.installments.length === 0 ? (
        <p style={{ color: 'var(--color-neutral-600)', marginBottom: 'var(--space-4)' }}>Nenhuma parcela neste mês.</p>
      ) : (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden', marginBottom: 'var(--space-4)' }}>
        <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
              {['Cliente', 'Vencimento', 'Valor', 'Status', 'Ação'].map((h) => (
                <th key={h} className={h === 'Ação' ? 'no-print' : undefined} style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.installments.map((inst, i) => (
              <tr key={inst.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td data-label="Cliente" data-mobile-title style={{ padding: '8px 12px' }}>{inst.clientName}</td>
                <td data-label="Vencimento" style={{ padding: '8px 12px' }}>{inst.dueDate}</td>
                <td data-label="Valor" data-mobile-summary style={{ padding: '8px 12px' }}>{formatCurrency(inst.amount)}</td>
                <td data-label="Status" data-mobile-summary style={{ padding: '8px 12px' }}>
                  <span style={{ color: STATUS_COLOR[inst.status], fontWeight: 600, fontSize: '0.85rem' }}>
                    {STATUS_LABEL[inst.status]}
                  </span>
                </td>
                <td data-label="Ação" className="responsive-table__actions no-print" style={{ padding: '8px 12px' }}>
                  {inst.status !== 'PAID' && (
                    <button
                      onClick={() => openReceivablePayment(inst.id)}
                      style={{
                        ...btnStyle,
                        background: 'var(--color-primary)',
                        color: 'var(--color-surface)',
                      }}
                    >
                      Registrar recebimento
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {/* Expense logs table */}
      <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-2)' }}>Despesas Fixas do Mês</h2>
      {data.expenseLogs.length === 0 ? (
        <p style={{ color: 'var(--color-neutral-600)' }}>Nenhuma despesa fixa ativa.</p>
      ) : (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-neutral-300)', borderRadius: 8, overflow: 'hidden' }}>
        <table className="responsive-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--color-primary-bg)', textAlign: 'left' }}>
              {['Despesa', 'Categoria', 'Dia', 'Valor', 'Status', 'Ação'].map((h) => (
                <th key={h} className={h === 'Ação' ? 'no-print' : undefined} style={{ padding: '8px 12px', fontSize: '0.85rem', color: 'var(--color-primary)' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.expenseLogs.map((log, i) => (
              <tr key={log.id} style={{ borderTop: '1px solid var(--color-neutral-300)', background: i % 2 === 1 ? 'var(--color-neutral-100)' : 'transparent' }}>
                <td data-label="Despesa" data-mobile-title style={{ padding: '8px 12px' }}>{log.expenseName}</td>
                <td data-label="Categoria" style={{ padding: '8px 12px', color: 'var(--color-neutral-600)' }}>{log.category ?? '—'}</td>
                <td data-label="Dia" style={{ padding: '8px 12px' }}>
                  {log.isRecurring
                    ? `Dia ${log.dueDay ?? '—'}`
                    : log.dueDate
                      ? new Date(log.dueDate + 'T12:00:00').toLocaleDateString('pt-BR')
                      : '—'}
                </td>
                <td data-label="Valor" data-mobile-summary style={{ padding: '8px 12px' }}>{formatCurrency(log.amount)}</td>
                <td data-label="Status" data-mobile-summary style={{ padding: '8px 12px' }}>
                  <span style={{ color: STATUS_COLOR[log.status], fontWeight: 600, fontSize: '0.85rem' }}>
                    {STATUS_LABEL[log.status]}
                  </span>
                </td>
                <td data-label="Ação" className="responsive-table__actions no-print" style={{ padding: '8px 12px' }}>
                  {log.status === 'PENDING' && (
                    <button
                      onClick={() => void handlePayExpenseLog(log.id)}
                      disabled={payingExpenseLogId === log.id}
                      style={{
                        ...btnStyle,
                        background: 'var(--color-primary)',
                        color: 'var(--color-surface)',
                        opacity: payingExpenseLogId === log.id ? 0.6 : 1,
                      }}
                    >
                      Marcar como pago
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </div>
  );
}

const inputSelectStyle: CSSProperties = {
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 6,
  padding: '8px 10px',
  background: 'var(--color-surface)',
  color: 'var(--color-neutral-900)',
  fontWeight: 600,
};

const filterLabelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  color: 'var(--color-neutral-700)',
  fontSize: '0.75rem',
  fontWeight: 700,
};
