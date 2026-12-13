import { plural } from '@/lib/format'
import type { PendingResponse, PendingRole } from './types'
export function radarBriefing(data: PendingResponse, role: PendingRole, filtered: boolean) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(new Date(data.generatedAt)))
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const scope = filtered ? 'No recorte selecionado' : 'Nas suas obras e registros'
  if (!data.total) return `${greeting}. ${scope}, nenhuma pendência foi encontrada.`
  const subject = role === 'FINANCE' ? 'Confira os recebimentos e os sinais das obras.' : role === 'SALES' ? 'Revise os orçamentos sem resposta, os prazos e a documentação.' : 'Escolha a próxima ação para sua operação.'
  return `${greeting}. ${scope}, há ${plural(data.summary.urgent, 'pendência urgente', 'pendências urgentes')} e ${plural(data.summary.attention, 'que exige', 'que exigem')} atenção. ${subject}`
}
