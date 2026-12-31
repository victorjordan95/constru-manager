# WhatsApp no Radar

Implementado na branch codex/whatsapp-radar, partindo de main 2ddb019. A conexão continua no whatsapp-dash; usuários respondem pelo WhatsApp. Cantrus acompanha conversas escolhidas e mostra evidências no Radar. Sem IA, OCR, chat ou envio de mensagens.

## Ativação

Piloto privado: com NODE_ENV=production, somente a conta victorjordan95+admin@gmail.com pode acessar o acompanhamento e as evidências, respeitando também o papel e a empresa. O servidor confere o e-mail persistido do usuário autenticado. Demais contas não veem o menu ou filtros, não recebem sinais no Radar e recebem 403 ao acessar os endpoints diretamente. GET /integrations/whatsapp/access retorna apenas a disponibilidade para a própria sessão. Desenvolvimento/testes mantêm os perfis anteriores para fixtures locais. A regra temporária está em server/src/features/whatsapp/whatsapp.access.ts; não depende de um novo login nem de configuração de ambiente adicional.

1. No dash, aplicar a migration 20261014023000_message_sync e reiniciar o processo próprio server.ts. As alterações correspondentes estão em whatsapp-dash.patch neste diretório e já foram aplicadas ao clone local C:/freela/whatsapp-dash. O patch pode ser verificado com git apply --check em uma cópia ainda sem as mudanças. Não aplicá-lo duas vezes.
2. No servidor do Cantrus, aplicar prisma migrate deploy com o schema server/src/prisma/schema.prisma. Migration aditiva: 20261014022000_whatsapp_radar. Nenhuma tabela anterior é removida.
3. Provisionar WHATSAPP_DASH_CONNECTIONS no ambiente do backend. Exemplo ilustrativo, substituindo todos os valores:

~~~json
{
  "ID_DA_EMPRESA": {
    "baseUrl": "https://dash.suaempresa.com",
    "sessionId": "ID_DA_LINHA_NO_DASH",
    "apiKey": "CHAVE_DE_API_DO_DASH",
    "webhookSecret": "SEGREDO_DO_WEBHOOK_COM_PELO_MENOS_32_CARACTERES"
  }
}
~~~

As credenciais não são retornadas pela API nem incluídas no bundle do navegador. O operador controla origens e linhas; administradores da empresa não podem configurar destinos HTTP arbitrários. Uma combinação origem/linha não pode aparecer em duas empresas. Mudança de origem/linha bloqueia os vínculos antigos até revisão operacional.

Com o mapa vazio (padrão), o worker não agenda timers nem consulta o banco. Assim, uma instalação ainda sem WhatsApp provisionado mantém o comportamento de repouso do servidor.

4. Reiniciar o backend. No Cantrus, abrir Radar da Obra → Acompanhar WhatsApp como ADMIN. Usar Conectar WhatsApp para QR Code ou Conectar pelo número para gerar código no mesmo celular. Depois de conectar o aparelho, habilitar o acompanhamento. Pareamento não ativa acompanhamento automaticamente.
5. No dash, criar webhook apontando para https://API_DO_CANTRUS/integrations/whatsapp/webhook/ID_DA_EMPRESA. Usar o mesmo segredo provisionado no backend. Selecionar message.received, message.sent e message.updated, ou todos os eventos. Localmente, o dash bloqueia destinos privados por padrão; WEBHOOK_ALLOW_PRIVATE=true deve ser usado somente no ambiente de desenvolvimento.
6. Buscar conversas e vinculá-las a obras da empresa. Cada conversa pertence a uma obra; para fornecedor compartilhado por várias obras, usar conversas/grupos específicos. Nenhuma mensagem de conversa não escolhida é persistida.
7. Usar Recuperar mensagens agora para conferir conectividade e observar o horário/erro de recuperação. O worker também recupera a cada 60 segundos, incluindo após reinício. O Radar já atualiza a cada 60 segundos em primeiro plano.

## Comportamento

- Documentos/imagens com boleto ou comprovante no nome/legenda geram candidatos. Mensagens financeiras recebidas e de saída podem ser conferidas. Não há extração de valores/vencimentos nem confirmação de autenticidade ou pagamento.
- Solicitações individuais com expressões explícitas (pode confirmar, poderia, preciso de, aguardo retorno, me envia, consegue) aparecem após 1–168 horas sem envio posterior válido. Padrão: 24h. Grupos acompanham documentos, sem inferir a quem uma solicitação se dirige.
- Leitura não encerra sinal. Um envio SENT/DELIVERED/READ estritamente posterior retira a condição temporal; PENDING/FAILED não. Exclusão/falha do último envio recalcula o estado. Isso não comprova conclusão do assunto.
- Conferir e descartar são decisões humanas persistentes; adiar permite retorno do sinal. Vínculo usa apenas custo existente da mesma obra e não altera saldo, pagamento, comprovante oficial do custo ou livro caixa. O anexo original continua disponível na evidência; vinculá-lo ao custo não importa o arquivo para o armazenamento do Cantrus.
- ADMIN configura e consulta todos os sinais. FINANCE consulta documentos. SALES consulta solicitações. A autorização é aplicada na API, inclusive em downloads e custos.
- Pausar a integração, remover vínculo ou cancelar obra torna a origem indisponível. Nenhum desses eventos comprova resolução no modo foco.

## Confiabilidade e limites

Webhook valida HMAC-SHA256 do corpo bruto e janela de cinco minutos. Só responde 202 depois da transação de persistência/classificação. Retries são idempotentes por integração+keyId; decisões humanas não são resetadas.

Recuperação usa updatedAt da origem com desempate por id, janela fechada por execução, sobreposição de cinco minutos e páginas de 20. Cada conversa avança seu watermark só após todas as páginas; falha preserva o anterior. Lease persistente impede duas execuções de sincronização concorrentes. Só mensagens enviadas a partir do início do vínculo são consideradas. O histórico disponível depende da sincronização real do dash; não é garantido todo o histórico do telefone.

As evidências são limitadas a 12.000 caracteres de texto e 1.000 de nome do arquivo. A inbox existente do dash mantém o texto completo. Respostas JSON têm limite de 2 MB; downloads, 25 MB, com timeout, sem redirects e forçados a anexo. Mensagens apagadas/legendas editadas são reavaliadas. Conteúdo truncado ou sem palavras reconhecidas pode exigir conferência manual.

## Verificação local

Banco dedicado: constru_whatsapp_test no PostgreSQL local de testes, separado do ambiente de desenvolvimento. Fonte real do dash testada separadamente no banco whatsapp_dash_test.

~~~powershell
node e2e/whatsapp-test-db.cjs --dash
# Após as migrations no banco dedicado e configuração .env.test:
npm --prefix server test -- --runInBand --testTimeout=30000
$env:VITE_API_BASE_URL='http://localhost:3000'
npm --prefix client test
node e2e/whatsapp-local.cjs
~~~

O teste de navegador usa API, banco e UI reais com fonte WhatsApp simulada e dados fictícios. Não envia mensagens nem acessa conversas reais. Evidências: docs/audit-evidence/whatsapp. Pareamento real, cadastro de webhook e implantação ainda dependem da configuração operacional acima.
