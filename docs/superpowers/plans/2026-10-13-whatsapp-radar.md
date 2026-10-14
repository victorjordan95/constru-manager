# WhatsApp no Radar — Implementation Plan

> Execução nesta sessão por superpowers:executing-plans, com testes antes da implementação e revisão independente ao fim. O usuário pediu plano e aplicação na mesma solicitação.

**Goal:** transformar documentos e pedidos explícitos de conversas escolhidas em pendências rastreáveis por obra, sem IA.
**Architecture:** dash mantém WhatsApp; Cantrus recebe webhooks assinados e reconcilia por API. Dados persistentes isolados por empresa alimentam o Radar existente.
**Tech Stack:** Express, Prisma/PostgreSQL, React/TanStack Query, Next route handler no dash, sem nova dependência de produção.
**Spec:** ../specs/2026-10-13-whatsapp-radar-design.md

## Global Constraints

Sem envio, IA, OCR ou movimentação financeira automática. ADMIN configura; documentos ADMIN/FINANCE; pedidos ADMIN/SALES. Segredos só no servidor. Nenhum deploy ou contato real nesta execução.

## Review Focus

Assinatura válida com sessão errada; documento acessado por SALES; custo de outra obra; mensagens sincronizadas fora da ordem; falha depois de uma página antes do watermark. Cada caso será exercitado nos testes do componente correspondente.

## Tasks

- [x] 1. Regras e contrato: testes de HMAC, classificação e prazos em server/src/features/whatsapp/whatsapp.rules.test.ts; implementar regras puras e configuração validada.
- [x] 2. Persistência: migration aditiva de integração, conversas e evidências; testes HTTP reais contra banco isolado para webhook, deduplicação, revisão, permissões e vínculo com custo. Implementar rotas e serviços na mesma feature, registrar em app.ts com raw body antes do JSON.
- [x] 3. Recuperação: endpoint incremental no dash, teste de cursor composto; cliente remoto com timeout/sem redirects, job com lease e sobreposição, inicialização em server.ts e ação manual de sincronização. Testar falha/retomada e mensagens tardias com servidor HTTP local.
- [x] 4. Radar e operação: acrescentar tipos e origem WhatsApp ao feed/estado; tela compacta para configuração de conversas e conferência; incluir link no Radar e manter polling existente. Testar autorização, contagem e navegação.
- [x] 5. Verificar: executar suítes, migration em banco de teste, builds/lint, fluxo de navegador desktop/mobile e revisão independente. Documentar configuração, evidências e limites reais. Atualizar wiki e log.

## Ledger

- Base: main 2ddb019 em checkout gerenciado isolado, branch codex/whatsapp-radar. Checkout original preservado.
- Ruling: configuração de conexão provisionada pelo operador via ambiente, em vez de permitir que administradores apontem o backend a URLs arbitrárias ou reivindiquem sessões de outras empresas. UI gerencia ativação e conversas.
- Ruling: executar diretamente após o plano porque o usuário pediu explicitamente “esboce ... e aplique”.

- Concluído: 437 testes de servidor, 113 de cliente, builds/lints, checks do dash e E2E desktop/mobile aprovados. Revisão independente sem pendências importantes após correções. Evidências em docs/audit-evidence/whatsapp-report.md.
- Ruling: último envio é recalculado a partir de estados SENT/DELIVERED/READ; exclusão e versões antigas não podem esconder pedidos. Payload de integração limitado a 12k e recuperação em páginas de 20; inbox do dash preservada.
- Entrega mantida na branch local para revisão. Publicação e configuração real das conexões permanecem operacionais, conforme docs/integrations/whatsapp-radar.md.
