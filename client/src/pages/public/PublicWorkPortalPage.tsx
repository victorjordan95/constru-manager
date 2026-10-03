import { useEffect, useRef, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { config } from '@/config/env'
import { formatCurrency } from '@/lib/format'
import { PixDialog, type PixDialogData } from '@/components/PixDialog'
import { formatWorkFileCategory } from '@/features/works/works.utils'
import {
  absoluteFileUrl, brDate, changeOrderStatusLabel, getPublicWorkPortal, paymentStatusLabel, stageStatusLabel, workStatusLabel,
} from './publicWorkPortal'
import './public-work-portal.css'

type Photo = { url: string; name: string }
const fileUrl = (path: string) => absoluteFileUrl(path, config.apiBaseUrl)

function Lightbox({ photos, index, onIndex, onClose }: { photos: Photo[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const prev = () => onIndex((index - 1 + photos.length) % photos.length)
  const next = () => onIndex((index + 1) % photos.length)

  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowLeft') prev()
      else if (event.key === 'ArrowRight') next()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const photo = photos[index]
  return (
    <div className="work-portal__lightbox" role="dialog" aria-modal="true" aria-label="Foto">
      <img src={fileUrl(photo.url)} alt={photo.name} />
      <div className="work-portal__lightbox-actions">
        {photos.length > 1 && <button type="button" onClick={prev}>Anterior</button>}
        {photos.length > 1 && <button type="button" onClick={next}>Próxima</button>}
        <button type="button" ref={closeRef} onClick={onClose}>Fechar</button>
      </div>
    </div>
  )
}

export function PublicWorkPortalPage() {
  const { token } = useParams({ from: '/acompanhar/$token' })
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['public-work-portal', token], queryFn: () => getPublicWorkPortal(token), retry: false })
  const [pix, setPix] = useState<PixDialogData | null>(null)
  const [lightbox, setLightbox] = useState<{ photos: Photo[]; index: number } | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  function openPhoto(photos: Photo[], index: number, opener: HTMLElement) {
    openerRef.current = opener
    setLightbox({ photos, index })
  }
  function closePhoto() {
    setLightbox(null)
    openerRef.current?.focus()
  }

  if (isLoading) return <main className="work-portal"><p>Carregando acompanhamento…</p></main>
  if (error && !(isAxiosError(error) && error.response?.status === 404)) {
    return <main className="work-portal"><h1>Não foi possível carregar</h1><p>Tente novamente em instantes.</p><button type="button" onClick={() => refetch()}>Tentar novamente</button></main>
  }
  if (error || !data) return <main className="work-portal"><h1>Link indisponível</h1><p>Este link não está mais ativo. Peça um novo para a empresa responsável.</p></main>

  const { organization: org, work, progress, stages, diary, documents, changeOrders, payments } = data
  const hasOpenWithoutPix = !!payments?.some((p) => p.status !== 'PAID' && !p.pix)

  return (
    <main className="work-portal">
      <header className="work-portal__company">
        {org.logoUrl && <img src={org.logoUrl} alt="" className="work-portal__logo" />}
        <div>
          <strong>{org.name}</strong>
          {org.phone && <a href={`tel:${org.phone}`}>{org.phone}</a>}
          {org.email && <a href={`mailto:${org.email}`}>{org.email}</a>}
        </div>
      </header>

      <section aria-labelledby="wp-work" className="work-portal__card">
        <h1 id="wp-work">{work.name}</h1>
        {work.address && <p>{work.address}</p>}
        <p>Status: {workStatusLabel(work.status)}</p>
        <p>Previsão: {brDate(work.plannedStartAt)} a {brDate(work.plannedEndAt)}</p>
        <div className="work-portal__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label="Andamento da obra">
          <div style={{ width: `${progress.percent}%` }} />
        </div>
        <p>{progress.percent}% · {progress.completedStages} de {progress.totalStages} etapas concluídas</p>
      </section>

      {stages.length === 0 && diary.length === 0 && documents.length === 0 && <p>A empresa ainda não publicou atualizações.</p>}

      {stages.length > 0 && (
        <section className="work-portal__card">
          <h2>Etapas</h2>
          <ol className="work-portal__list">
            {stages.map((stage, i) => (
              <li key={i}>
                <span>{stage.name}</span>
                <span className="work-portal__badge">{stageStatusLabel(stage.status)}</span>
                {stage.status === 'COMPLETED' && stage.completedAt
                  ? <small>Concluída em {brDate(stage.completedAt)}</small>
                  : stage.dueDate && <small>Prevista para {brDate(stage.dueDate)}</small>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {diary.length > 0 && (
        <section className="work-portal__card">
          <h2>Atualizações</h2>
          {diary.map((entry) => (
            <article key={entry.id} className="work-portal__entry">
              <time dateTime={entry.happenedAt}>{brDate(entry.happenedAt)}</time>
              <p className="work-portal__body">{entry.body}</p>
              {entry.photos.length > 0 && (
                <div className="work-portal__photos">
                  {entry.photos.map((photo, i) => (
                    <button key={photo.url} type="button" aria-label={`Ampliar foto: ${photo.name}`} onClick={(e) => openPhoto(entry.photos, i, e.currentTarget)}>
                      <img src={fileUrl(photo.url)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {documents.length > 0 && (
        <section className="work-portal__card">
          <h2>Documentos</h2>
          <ul className="work-portal__list">
            {documents.map((doc) => (
              <li key={doc.url}>
                <a href={fileUrl(doc.url)} target="_blank" rel="noreferrer">{doc.name}</a>
                <small>{formatWorkFileCategory(doc.category)} · {brDate(doc.createdAt)}</small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {changeOrders.length > 0 && (
        <section className="work-portal__card">
          <h2>Aditivos</h2>
          <ul className="work-portal__list">
            {changeOrders.map((order, i) => (
              <li key={i}>
                <span>{order.title}</span>
                <small>{formatCurrency(order.amount)} · +{order.additionalDays} dias · {changeOrderStatusLabel(order.status)}</small>
                {order.status === 'SHARED' && <small>Use o link de aprovação enviado pela empresa.</small>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {payments && payments.length > 0 && (
        <section className="work-portal__card">
          <h2>Pagamentos</h2>
          <ul className="work-portal__list">
            {payments.map((p, i) => (
              <li key={i}>
                <span>{p.label}</span>
                <span className="work-portal__badge">{paymentStatusLabel(p.status)}</span>
                <small>Vencimento: {brDate(p.dueDate)} · Valor: {formatCurrency(p.amount)} · Restante: {formatCurrency(p.remainingAmount)}</small>
                {p.pix && (
                  <button type="button" className="work-portal__btn" onClick={() => setPix({ payload: p.pix!.payload, label: p.label, amount: p.remainingAmount, dueDate: p.dueDate, companyName: org.name })}>
                    Pagar com Pix
                  </button>
                )}
              </li>
            ))}
          </ul>
          {hasOpenWithoutPix && <p>Combine o pagamento com {org.name}.</p>}
        </section>
      )}

      <footer><small>Página de acompanhamento gerada pelo Cantrus.</small></footer>

      {lightbox && <Lightbox photos={lightbox.photos} index={lightbox.index} onIndex={(index) => setLightbox({ ...lightbox, index })} onClose={closePhoto} />}
      <PixDialog pix={pix} showWhatsApp={false} onClose={() => setPix(null)} />
    </main>
  )
}
