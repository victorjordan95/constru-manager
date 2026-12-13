import { useToast } from '@/stores/toastStore'
import { awaitsClient, followUpMessage, followUpUrl } from './followUp'
import { useRecordFollowUp } from './hooks'
import type { Quote } from './types'

const day = (value: string) => new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

export function QuoteFollowUp({ quote }: { quote: Quote }) {
  const toast = useToast()
  const record = useRecordFollowUp()
  if (!awaitsClient(quote)) return null

  const link = quote.publicLinks?.[0]
  const message = followUpMessage({ clientName: quote.client.name, quoteNumber: quote.quoteNumber, url: `${window.location.origin}/p/quotes/${quote.publicToken}`, validUntil: quote.validUntil })
  const facts = [
    link ? `Enviado em ${day(link.sentAt)}` : null,
    quote.status === 'VIEWED' || link?.firstViewedAt ? (link?.lastViewedAt ? `Cliente abriu o link em ${day(link.lastViewedAt)}` : 'Cliente abriu o link') : 'Cliente ainda não abriu o link',
    quote.lastFollowUpAt ? `Último lembrete em ${day(quote.lastFollowUpAt)}` : null,
  ].filter(Boolean).join(' · ')

  const register = () => record.mutate(quote.id, { onError: () => toast.error('Não foi possível registrar o lembrete. O Radar continuará cobrando.') })

  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      register()
      toast.success('Mensagem copiada.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie.')
    }
  }

  const button: React.CSSProperties = { padding: '6px var(--space-2)', borderRadius: 4, fontSize: '0.875rem', fontWeight: 600, border: '1px solid var(--color-primary)', cursor: 'pointer', textDecoration: 'none' }

  return (
    <section className="no-print" aria-label="Acompanhar cliente" style={{ border: '1px solid var(--color-neutral-300)', borderRadius: 8, background: 'var(--color-surface)', padding: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
      <h2 style={{ fontSize: '1rem', margin: 0 }}>Aguardando resposta do cliente</h2>
      <p style={{ fontSize: '0.875rem', color: 'var(--color-neutral-600)', margin: '4px 0 var(--space-1)' }}>{facts}</p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.875rem', background: 'var(--color-neutral-100)', borderRadius: 6, padding: 'var(--space-1)', margin: '0 0 var(--space-1)' }}>{message}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <a href={followUpUrl(quote.client.phone, message)} target="_blank" rel="noreferrer" onClick={register} style={{ ...button, background: 'var(--color-primary)', color: '#fff' }}>Abrir no WhatsApp</a>
        <button type="button" onClick={() => void copy()} style={{ ...button, background: 'transparent', color: 'var(--color-primary)' }}>Copiar mensagem</button>
      </div>
      <p style={{ fontSize: '0.75rem', color: 'var(--color-neutral-600)', margin: '4px 0 0' }}>Depois de abrir ou copiar, o Radar deixa de cobrar este orçamento por alguns dias.</p>
    </section>
  )
}
