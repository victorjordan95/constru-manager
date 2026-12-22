import { useState } from 'react'
import { unsubscribeTrialEmails } from '@/lib/publicApi'

type Props = { o?: string; t?: string }
type State = 'idle' | 'sending' | 'done' | 'error'

// Link "parar de receber" of the trial e-mails. Opening the page changes
// nothing (mail scanners open links); the click on the button does.
export function StopTrialEmailsPage({ o, t }: Props) {
  const [state, setState] = useState<State>('idle')
  const valid = Boolean(o && t)

  async function stop() {
    if (!o || !t) return
    setState('sending')
    try {
      await unsubscribeTrialEmails(o, t)
      setState('done')
    } catch {
      setState('error')
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: '64px auto', padding: '0 16px', fontFamily: 'sans-serif' }}>
      <h1>E-mails do período de teste</h1>
      {!valid && <p role="alert">Link incompleto. Abra o link direto do e-mail que você recebeu.</p>}
      {valid && state !== 'done' && (
        <>
          <p>Clique abaixo para não receber mais os e-mails do período de teste do Cantrus. Sua conta continua funcionando normalmente.</p>
          <button type="button" className="works-action-button works-action-button--primary" disabled={state === 'sending'} onClick={() => void stop()}>
            Parar de receber
          </button>
          {state === 'error' && <p role="alert">Não foi possível concluir. O link pode estar inválido; tente de novo pelo e-mail.</p>}
        </>
      )}
      {state === 'done' && <p role="status">Pronto: você não vai receber mais esses e-mails.</p>}
    </main>
  )
}
