import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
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
const twoDigits = (n: number) => String(n).padStart(2, '0')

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
    <div className="wp-lightbox" role="dialog" aria-modal="true" aria-label="Foto">
      <img src={fileUrl(photo.url)} alt={photo.name} />
      <div className="wp-lightbox__actions">
        {photos.length > 1 && <button type="button" onClick={prev}>Anterior</button>}
        {photos.length > 1 && <button type="button" onClick={next}>Próxima</button>}
        <button type="button" ref={closeRef} onClick={onClose}>Fechar</button>
      </div>
    </div>
  )
}

function Mark() {
  return (
    <svg className="wp-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h5v13h13v5H3z" fill="currentColor" />
      <path d="M11 3h2v2h-2zM15 3h2v2h-2zM19 3h2v2h-2zM19 7h2v2h-2zM19 11h2v2h-2z" fill="currentColor" opacity=".55" />
    </svg>
  )
}

/** Shell shared by the loaded page and its loading/error states, so the font and theme never flash. */
function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-page="portal">
      <Helmet>
        <title>{title}</title>
        <meta name="robots" content="noindex" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&display=swap" />
      </Helmet>
      {children}
      <footer className="wp-footer">
        <Mark />
        <span>Acompanhamento da obra pelo Cantrus</span>
      </footer>
    </div>
  )
}

function Section({ id, title, count, children }: { id: string; title: string; count?: number; children: ReactNode }) {
  return (
    <section className="wp-section" aria-labelledby={id}>
      <h2 id={id} className="wp-section__title">
        {title}
        {count !== undefined && <span>{count}</span>}
      </h2>
      {children}
    </section>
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

  if (isLoading) {
    return <Shell title="Acompanhamento da obra"><main className="wp-state"><p>Carregando acompanhamento…</p></main></Shell>
  }
  if (error && !(isAxiosError(error) && error.response?.status === 404)) {
    return (
      <Shell title="Acompanhamento da obra">
        <main className="wp-state">
          <h1>Não foi possível carregar</h1>
          <p>Tente novamente em instantes.</p>
          <button type="button" className="wp-btn" onClick={() => refetch()}>Tentar novamente</button>
        </main>
      </Shell>
    )
  }
  if (error || !data) {
    return (
      <Shell title="Link indisponível">
        <main className="wp-state">
          <h1>Link indisponível</h1>
          <p>Este link não está mais ativo. Peça um novo para a empresa responsável.</p>
        </main>
      </Shell>
    )
  }

  const { organization: org, work, progress, stages, diary, documents, changeOrders, payments } = data
  const hasOpenWithoutPix = !!payments?.some((p) => p.status !== 'PAID' && !p.pix)
  const nothingYet = stages.length === 0 && diary.length === 0 && documents.length === 0

  return (
    <Shell title={`${work.name} · ${org.name}`}>
      <header className="wp-top">
        <div className="wp-top__org">
          {org.logoUrl && <img src={org.logoUrl} alt="" className="wp-top__logo" />}
          <strong>{org.name}</strong>
        </div>
        {(org.phone || org.email) && (
          <nav className="wp-top__contact" aria-label={`Contato de ${org.name}`}>
            {org.phone && <a href={`tel:${org.phone}`}>{org.phone}</a>}
            {org.email && <a href={`mailto:${org.email}`}>{org.email}</a>}
          </nav>
        )}
      </header>

      <section className="wp-hero" aria-labelledby="wp-work">
        <div className="wp-hero__inner">
          <p className="wp-hero__eyebrow">
            Acompanhamento da obra
            <span className={`wp-pill wp-pill--${work.status.toLowerCase()}`}>{workStatusLabel(work.status)}</span>
          </p>
          <h1 id="wp-work" className="wp-hero__title">{work.name}</h1>
          {work.address && <p className="wp-hero__address">{work.address}</p>}

          <div className="wp-hero__meter">
            <p className="wp-hero__pct"><b>{progress.percent}%</b><span>concluída</span></p>
            <div
              className="wp-courses"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              aria-label="Andamento da obra"
            >
              {stages.length > 0
                ? stages.map((stage, i) => <i key={i} className={`is-${stage.status.toLowerCase()}`} />)
                : <i className="is-fill" style={{ '--v': progress.percent / 100 } as CSSProperties} />}
            </div>
            <dl className="wp-hero__facts">
              <div><dt>Início</dt><dd>{brDate(work.plannedStartAt)}</dd></div>
              <div><dt>Entrega prevista</dt><dd>{brDate(work.plannedEndAt)}</dd></div>
              <div><dt>Etapas</dt><dd>{progress.completedStages} de {progress.totalStages}</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <main className="wp-body">
        {nothingYet && <p className="wp-empty">A empresa ainda não publicou atualizações.</p>}

        {stages.length > 0 && (
          <Section id="wp-stages" title="Etapas" count={stages.length}>
            <ol className="wp-stages">
              {stages.map((stage, i) => (
                <li key={i} className={`wp-stage is-${stage.status.toLowerCase()}`}>
                  <span className="wp-stage__num" aria-hidden="true">{twoDigits(i + 1)}</span>
                  <span className="wp-stage__brick" aria-hidden="true" />
                  <div className="wp-stage__text">
                    <strong>{stage.name}</strong>
                    <small>
                      {stage.status === 'COMPLETED' && stage.completedAt
                        ? `Concluída em ${brDate(stage.completedAt)}`
                        : stage.dueDate ? `Prevista para ${brDate(stage.dueDate)}` : stageStatusLabel(stage.status)}
                    </small>
                  </div>
                  <span className="wp-stage__status">{stageStatusLabel(stage.status)}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {payments && payments.length > 0 && (
          <Section id="wp-payments" title="Pagamentos" count={payments.length}>
            <ul className="wp-payments">
              {payments.map((p, i) => (
                <li key={i} className={`wp-payment is-${p.status.toLowerCase()}`}>
                  <div className="wp-payment__head">
                    <span className="wp-payment__label">{p.label}</span>
                    <span className={`wp-pill wp-pill--${p.status.toLowerCase()}`}>{paymentStatusLabel(p.status)}</span>
                  </div>
                  <p className="wp-payment__amount">{formatCurrency(p.status === 'PAID' ? p.amount : p.remainingAmount)}</p>
                  <p className="wp-payment__meta">
                    Vencimento {brDate(p.dueDate)}
                    {p.status !== 'PAID' && p.remainingAmount !== p.amount && ` · de ${formatCurrency(p.amount)}`}
                  </p>
                  {p.pix && p.status !== 'PAID' && (
                    <button
                      type="button"
                      className="wp-btn"
                      onClick={() => setPix({ payload: p.pix!.payload, label: p.label, amount: p.remainingAmount, dueDate: p.dueDate, companyName: org.name })}
                    >
                      Pagar com Pix
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {hasOpenWithoutPix && <p className="wp-note">Combine o pagamento com {org.name}.</p>}
          </Section>
        )}

        {diary.length > 0 && (
          <Section id="wp-diary" title="Atualizações" count={diary.length}>
            <div className="wp-diary">
              {diary.map((entry) => (
                <article key={entry.id} className="wp-entry">
                  <time dateTime={entry.happenedAt}>{brDate(entry.happenedAt)}</time>
                  <div>
                    <p className="wp-entry__body">{entry.body}</p>
                    {entry.photos.length > 0 && (
                      <div className="wp-photos">
                        {entry.photos.map((photo, i) => (
                          <button key={photo.url} type="button" aria-label={`Ampliar foto: ${photo.name}`} onClick={(e) => openPhoto(entry.photos, i, e.currentTarget)}>
                            <img src={fileUrl(photo.url)} alt="" loading="lazy" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </Section>
        )}

        {changeOrders.length > 0 && (
          <Section id="wp-change-orders" title="Aditivos" count={changeOrders.length}>
            <ul className="wp-rows">
              {changeOrders.map((order, i) => (
                <li key={i}>
                  <div>
                    <strong>{order.title}</strong>
                    <small>
                      {formatCurrency(order.amount)} · +{order.additionalDays} dias
                      {order.status === 'SHARED' && ' · Use o link de aprovação enviado pela empresa.'}
                    </small>
                  </div>
                  <span className={`wp-pill wp-pill--${order.status.toLowerCase()}`}>{changeOrderStatusLabel(order.status)}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {documents.length > 0 && (
          <Section id="wp-docs" title="Documentos" count={documents.length}>
            <ul className="wp-rows">
              {documents.map((doc) => (
                <li key={doc.url}>
                  <div>
                    <a href={fileUrl(doc.url)} target="_blank" rel="noreferrer">{doc.name}</a>
                    <small>{formatWorkFileCategory(doc.category)} · {brDate(doc.createdAt)}</small>
                  </div>
                  <svg className="wp-rows__icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>

      {lightbox && <Lightbox photos={lightbox.photos} index={lightbox.index} onIndex={(index) => setLightbox({ ...lightbox, index })} onClose={closePhoto} />}
      <PixDialog pix={pix} showWhatsApp={false} onClose={() => setPix(null)} />
    </Shell>
  )
}
