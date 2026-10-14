import { api } from '@/lib/axios'
export type IntegrationStatus = { configured: boolean; enabled: boolean; connectionChanged: boolean; lastSyncedAt: string | null; lastError: string | null }
export type ChatChoice = { jid: string; name: string | null; isGroup: boolean }
export type Binding = { id: string; name: string; chatJid: string; work: { id: string; name: string }; followUpHours: number; financialDocuments: boolean; syncedAt: string | null }
export type Evidence = { id: string; kind: 'BILL' | 'PROOF' | 'REQUEST'; text: string | null; mediaName: string | null; hasMedia: boolean; sentAt: string; fromMe: boolean; reviewStatus: string; snoozedUntil: string | null; linkedCostId: string | null; chatName: string; work: { id: string; name: string } }
export const getIntegration = async () => (await api.get<IntegrationStatus>('/integrations/whatsapp')).data
export const getBindings = async () => (await api.get<Binding[]>('/integrations/whatsapp/bindings')).data
export const getChatChoices = async (q: string) => (await api.get<{ data: ChatChoice[]; limited: boolean }>('/integrations/whatsapp/chats', { params: { q: q || undefined } })).data
export const getEvidence = async (id: string) => (await api.get<Evidence>('/integrations/whatsapp/messages/' + encodeURIComponent(id))).data
// Same clock as the Radar: São Paulo time, no seconds.
export const formatWhen = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
export const isForbidden = (error: unknown) => (error as { response?: { status?: number } })?.response?.status === 403
export function errorMessage(error: unknown) {
  const data = (error as { response?: { data?: { code?: string; error?: string } } })?.response?.data
  const messages: Record<string, string> = {
    WHATSAPP_SOURCE_UNAVAILABLE: 'Não foi possível consultar a conexão. Tente sincronizar novamente.',
    WHATSAPP_SYNC_CONTRACT: 'Atualize o dash para habilitar a recuperação de mensagens.',
    WHATSAPP_SOURCE_RESPONSE: 'A conexão retornou uma resposta inválida ou grande demais. Confira a versão do dash.',
    WHATSAPP_CONFIGURATION: 'A configuração da integração precisa ser revisada pelo operador.',
  }
  return messages[data?.code ?? ''] ?? (data?.error && data.error !== 'An unexpected error occurred' ? data.error : 'Não foi possível concluir. Tente novamente.')
}
