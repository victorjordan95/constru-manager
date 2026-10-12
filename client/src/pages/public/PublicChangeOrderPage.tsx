import { useState, type FormEvent } from 'react'
import { useParams } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { publicApi } from '@/lib/publicApi'
import { formatCurrency } from '@/lib/format'
import { commercialMessage } from '@/features/works/commercial-error'
import '@/features/works/work-commercial.css'
import { PageLoading } from '@/components/PageLoading'

type PublicOrder = { snapshot: { companyName: string; workName: string; title: string; scope: string; amount: number; additionalDays: number; dueDate: string; validUntil: string }; status: string; decidedBy: string | null; decidedAt: string | null }
export function PublicChangeOrderPage() {
  const { token } = useParams({ from: '/p/change-orders/$token' })
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['public-change-order', token], queryFn: async () => (await publicApi.get<PublicOrder>(`/public/change-orders/${encodeURIComponent(token)}`)).data, retry: false })
  const [message, setMessage] = useState('')
  const mutation = useMutation({ mutationFn: async (body: unknown) => publicApi.post(`/public/change-orders/${encodeURIComponent(token)}/decision`, body), onSuccess: async () => { setMessage(''); await refetch() }, onError: err => setMessage(commercialMessage(err)) })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    const decision = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')
    if (decision !== 'ACCEPTED' && decision !== 'REJECTED') return
    mutation.mutate({ decision, name: form.get('name'), consent: form.get('consent') === 'on' })
  }
  if (isLoading) return <main className="public-change-order"><PageLoading /></main>
  if (error || !data) return <main className="public-change-order"><h1>Aditivo indisponível</h1><p role="alert">{commercialMessage(error)}</p></main>
  const { snapshot: order } = data
  return <main className="public-change-order"><p>{order.companyName} · {order.workName}</p><h1>{order.title}</h1><p className="commercial-scope">{order.scope}</p><div className="commercial-metrics"><div><span>Valor adicional</span><strong>{formatCurrency(order.amount)}</strong></div><div><span>Prazo adicional</span><strong>{order.additionalDays} dias</strong></div></div><p>Vencimento do adicional: {order.dueDate.slice(0, 10).split('-').reverse().join('/')}. Decisão disponível até {order.validUntil.slice(0, 10).split('-').reverse().join('/')} (calendário UTC).</p><p>O aceite autoriza este serviço, acrescenta o valor ao contrato e os dias ao prazo previsto da obra. Não realiza cobrança automática.</p>
    {message && <p role="alert" className="commercial-error">{message}</p>}
    {data.status === 'SHARED' ? <form className="commercial-form" onSubmit={submit}><label className="commercial-wide">Seu nome completo<input name="name" autoComplete="name" required minLength={2} maxLength={160} /></label><label className="commercial-consent commercial-wide"><input type="checkbox" name="consent" required /><span>Li o escopo, o valor e o prazo e confirmo que posso registrar esta decisão pelo contratante.</span></label><div className="commercial-actions"><button className="works-action-button works-action-button--primary" value="ACCEPTED" disabled={mutation.isPending}>Aceitar aditivo</button><button className="works-action-button" value="REJECTED" disabled={mutation.isPending}>Recusar aditivo</button></div></form> : <div role="status"><h2>{data.status === 'ACCEPTED' ? 'Aditivo aceito' : 'Aditivo recusado'}</h2><p>Decisão registrada por {data.decidedBy}{data.decidedAt ? ` em ${new Date(data.decidedAt).toLocaleString('pt-BR')}` : ''}.</p></div>}
  </main>
}
