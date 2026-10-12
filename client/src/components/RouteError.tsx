import { EmptyState } from './EmptyState'

const alertIcon = 'M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z'

/** Router error boundary; the router's onCatch has already reported the error to Rollbar. */
export function RouteError() {
  return (
    <div role="alert">
      <EmptyState
        iconPath={alertIcon}
        title="Algo deu errado nesta tela"
        description="Já fomos avisados do problema. Recarregue a página; se continuar, volte ao início e tente de novo em alguns minutos."
        action={
          <>
            {/* A full reload also recovers from stale chunks after a deploy. */}
            <button type="button" className="p-btn p-btn--primary" onClick={() => window.location.reload()}>Recarregar página</button>{' '}
            <a className="p-btn p-btn--secondary" href="/">Ir para o início</a>
          </>
        }
      />
    </div>
  )
}
