import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/lib/publicApi', () => ({ unsubscribeTrialEmails: vi.fn() }))

import { StopTrialEmailsPage } from './StopTrialEmailsPage'
import { unsubscribeTrialEmails } from '@/lib/publicApi'

describe('StopTrialEmailsPage', () => {
  it('asks for one click and does not unsubscribe just by opening', () => {
    const html = renderToStaticMarkup(<StopTrialEmailsPage o="org1" t="sig" />)
    expect(html).toContain('Parar de receber')
    expect(html).toContain('Sua conta continua funcionando normalmente.')
    expect(unsubscribeTrialEmails).not.toHaveBeenCalled()
  })

  it('explains an incomplete link and shows no button', () => {
    const html = renderToStaticMarkup(<StopTrialEmailsPage o="org1" />)
    expect(html).toContain('Link incompleto')
    expect(html).not.toContain('<button')
  })
})
