# Revisão para publicação — WhatsApp no Radar

PR: https://github.com/victorjordan95/constru-manager/pull/11
Base revisada: origin/main 3d21ce46b634ac6e956f56d855451f5875e8d21b, incluindo o favicon já publicado.

Revisão independente examinou autorização por organização/papel, assinatura do corpo bruto, evidências/mídia, deduplicação e watermark, semântica de conferência/financeiro, migration aditiva e patch da origem.

## Achado corrigido

P2: worker consultava Postgres a cada 60s mesmo sem WHATSAPP_DASH_CONNECTIONS. A produção atual usa Railway com repouso quando ociosa, e a integração ainda não foi provisionada. Polling incondicional impediria o repouso e adicionaria consumo antes de qualquer uso.

Correção: startWhatsappSync retorna um encerrador vazio antes de qualquer consulta/timer se o mapa provisionado estiver vazio. Regressão observada no teste antes da correção (uma consulta inesperada). Testes cobrem também conexão provisionada, preservando a recuperação normal.

Nenhum outro achado importante confirmado na revisão. Migrations são executadas pelo start command existente no Railway antes de npm start. O provisionamento da integração permanece separado da publicação; não há credenciais configuradas em produção nesta revisão.

CI anterior da PR: https://github.com/victorjordan95/constru-manager/actions/runs/38571181416 — client, server e e2e aprovados. A revisão final da correção e a CI do novo head serão verificadas antes do merge.
