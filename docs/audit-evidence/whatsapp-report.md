# WhatsApp no Radar — entrega local

Base: main 2ddb019; branch codex/whatsapp-radar em checkout gerenciado separado. Alterações anteriores do diretório C:/freela/constru-manager foram preservadas.

## Entregue

Conexões provisionadas por empresa, ativação por ADMIN, seleção de conversas e vínculo com obra; webhook HMAC e persistência transacional/idempotente; recuperação periódica com watermark, lease e cursor composto na origem. Regras sem IA para possíveis boletos/comprovantes e solicitações explícitas sem envio posterior. Evidências e ações de conferir, descartar, adiar, baixar e vincular a custo; acesso financeiro separado de SALES. Radar e modo foco integrados, polling existente de 60s preservado.

No dash: updatedAt indexado e migration aditiva, endpoint incremental, eventos de atualização, mensagens antigas no upsert entregues ao webhook e captions editadas corretamente interpretadas. A inbox existente mantém o conteúdo completo; apenas payloads de integração limitam o texto. Patch completo em ../integrations/whatsapp-dash.patch, aplicado no clone local e validado por git apply --reverse --check.

## Evidências

- Servidor: **55 suítes, 437 testes aprovados**, execução completa com --runInBand --testTimeout=30000. Registro em whatsapp/server-suite.txt.
- Cliente: **26 arquivos, 113 testes aprovados**. Build e lint aprovados.
- Servidor: build TypeScript aprovado.
- Dash: build Next/TypeScript, lint e selfcheck aprovados; scripts/sync-check.ts e scripts/sync-db-check.ts aprovados.
- Banco isolado do dash: teste real de empate de timestamp com paginação, mensagem histórica com send time antigo, limite de DTO para texto de 64k e edição real de caption pelo handler do Baileys.
- Navegador: e2e/whatsapp-local.cjs aprovado com API/Postgres/UI reais e fonte WhatsApp simulada. Configuração, seleção de conversa, webhook→Radar, download, vínculo sem pagamento, conferência por SALES, bloqueio financeiro, recuperação sem webhook, falha visível e ausência de overflow desktop/mobile. Registro e capturas em whatsapp/.
- Revisão independente identificou três problemas corrigidos: último envio inválido/antigo, tamanho de payload e captions editadas. Rechecagem sem pendências importantes.
- Detector mecânico de interface: nenhum achado nos três arquivos novos de UI/CSS. Revisão visual desktop/mobile concluída.

## Operação e limites

Migration do dash aplicada ao banco local wa em localhost:5442 após verificar que o destino era loopback. Migrations do Cantrus exercitadas em constru_whatsapp_test; nenhum banco de produção alterado. Builds não foram publicados e nenhuma mensagem real foi enviada ou conversa real consultada nos testes.

Para uso real, configurar WHATSAPP_DASH_CONNECTIONS no backend, cadastrar webhook correspondente no dash e reiniciar os serviços com as migrations. Orientação completa em ../integrations/whatsapp-radar.md.

Não há IA/OCR, extração automática de vencimento/valor, recebimento financeiro automático, envio de WhatsApp ou importação do anexo para o armazenamento do Cantrus. O vínculo com custo registra a associação e a conferência, sem alterar comprovante oficial, status do custo ou pagamentos. Histórico completo do telefone não é garantido.

## Ambiente de verificação

Dependências instaladas por npm ci no checkout isolado. O download do engine Prisma encontrou erro de certificado; a geração usou os binários locais já instalados da mesma versão 6.19.3, sem desligar validação TLS. VITE_API_BASE_URL foi configurado explicitamente para os testes do cliente. O banco de teste tem nome dedicado e fixtures são removidas ao final.
