# PRD — Cantrus: margem, aditivos e ativação

Versão 1.0 • 05/09/2026 • Estado: execução autorizada pelo usuário, escopo P0 recomendado enquanto a preferência de expansão está pendente.

## 1. Objetivo

Permitir que uma pequena empresa de reformas saiba quanto contratou, quanto comprometeu, quanto pagou e qual resultado espera por obra. Transformar serviços extras em acordos rastreáveis antes de aumentar a receita e o prazo. Reduzir o trabalho para trazer a primeira obra ao sistema.

Fontes: `mercado-cantrus.html`, `auditoria-2026-09-05.md`, módulos de orçamento, financeiro e obras existentes. Este PRD define a entrega de lançamento P0; P1/P2 abaixo são a sequência posterior, não funcionalidades já disponíveis.

## 2. Usuários e permissões

| Operação | ADMIN | SALES | FINANCE | Público |
|---|---|---|---|---|
| Consultar margem e custos da própria empresa | Sim | Sim | Sim | Não |
| Definir/importar orçamento de custo | Sim | Sim | Não | Não |
| Registrar compromisso de custo com comprovante opcional | Sim | Sim | Sim | Não |
| Efetivar pagamento/cancelar custo | Sim | Não | Sim | Não |
| Criar, compartilhar, cancelar aditivo | Sim | Sim | Não | Não |
| Consultar aditivo da própria empresa | Sim | Sim | Sim | Somente snapshot do link |
| Aceitar/recusar aditivo | Não via sessão interna | Não via sessão interna | Não | Token válido + identificação e consentimento |
| Exportar orçamento/custos da obra | Sim | Sim | Sim | Não |

Todas as consultas e mutações validam organização, obra e etapa. Referências de outra organização retornam 404 ou erro de validação sem dados do recurso. SUPER_ADMIN não recebe acesso implícito aos dados comerciais.

## 3. Escopo e sequência

1. Estabilização: integrar seis correções anteriores, eliminar alertas npm, executar banco/migrations/testes reais, corrigir novos defeitos reproduzidos e fechar riscos de webhook, sessões, recorrências e arquivos.
2. Custos e margem: orçamento de custo por etapa, compromissos, pagamento em caixa uma única vez, cancelamento e visão de resultado.
3. Aditivos: proposta imutável compartilhada, decisão pública idempotente, atualização atômica de contrato e recebível.
4. Ativação: importação CSV com prévia/validação, exportação aberta, modelo de reforma e registro móvel com comprovante.
5. Validação: suíte unitária/integrada completa, E2E desktop/mobile e jornada de produção após publicação.

## 4. Regras financeiras

- Valores em centavos inteiros positivos, limite máximo de 2.000.000.000 por entrada; agregados validados para não exceder o armazenamento Int do Prisma.
- Preço de venda nunca é usado como custo. Orçamento de custo é informação própria, preenchida pelo usuário.
- Receita contratada é `Sale.total`, incluindo aditivos aceitos. O valor original do orçamento e seu snapshot público não são reescritos.
- Custo previsto é a soma das linhas de orçamento de custo.
- Realizado é a soma dos custos PAID; comprometido é a soma dos custos COMMITTED. CANCELLED não entra no cálculo.
- Por etapa (incluindo grupo sem etapa): custo projetado = máximo entre orçamento da etapa e realizado + comprometido da etapa. Isso mantém saldo orçado a executar e reconhece estouros sem duplicar compromissos pagos.
- Margem prevista = receita contratada − custo previsto. Margem projetada = receita contratada − custo projetado. Percentual = margem / receita × 100; receita zero retorna percentual nulo.
- Margem não equivale ao saldo de caixa. Valores não incluem despesas gerais não apropriadas à obra. A tela explicita esse limite.
- Pagar compromisso muda seu estado para PAID e cria exatamente uma CashTransaction EXPENSE na mesma transação. Retry/concorrrência não duplica caixa. COMMITTED pode ser cancelado; PAID não pode ser cancelado nessa versão (estorno exige fluxo contábil posterior).
- Recebíveis de aditivo são parcelas próprias, não pagamento automático. Aceite não aumenta `paidAmount`.

## 5. Custos por obra

### Jornada

Abrir obra → seção Custos e margem → definir linhas orçadas → registrar compromisso com descrição, categoria, valor, data e etapa opcional → anexar comprovante existente da mesma obra ou enviar arquivo pelo fluxo autenticado → financeiro efetiva pagamento → painel e livro caixa refletem a mesma operação.

### Dados

`WorkBudgetLine`: id, workId, stageId opcional, description, amount, createdAt.

`WorkCost`: id, workId, stageId opcional, receiptFileId opcional, description, category, amount, dueDate, status(COMMITTED/PAID/CANCELLED), paidAt opcional, requestKey única por obra, createdAt, updatedAt. Vínculo 1:1 com CashTransaction pelo workCostId. Organização é obtida pela obra e obrigatória no filtro de autorização.

### Endpoints

- GET `/works/:id/costs`: orçamento, custos, resumo por etapa e métricas de margem.
- POST `/works/:id/budget`: linhas de orçamento; soma máxima e etapa validadas.
- DELETE `/works/:id/budget/:lineId`: remove linha planejada, não lançamento realizado; audita.
- POST `/works/:id/costs`: cria compromisso; requestKey evita reenvio duplicado e rejeita payload divergente.
- POST `/works/:id/costs/:costId/pay`: liquida uma vez; idempotente no recurso.
- POST `/works/:id/costs/:costId/cancel`: somente pendente; idempotente para já cancelado.

### Critérios

Receita 100.000, orçamento 75.000, realizado 40.000 e comprometido 20.000 no mesmo grupo: projeção 75.000, margem 25.000. Se custos alcançam 82.000, projeção 82.000 e margem 18.000. Efetivar compromisso reduz comprometido e aumenta realizado sem alterar projeção nem duplicar despesa.

Testar valores inválidos, empresa B, etapa de outra obra, comprovante de outra obra, cancelamento e concorrência em pagamento. A função financeira é determinística e possui testes próprios.

## 6. Aditivos

### Jornada

Na obra → Novo aditivo → título, escopo, valor, dias adicionais, vencimento da parcela e validade → gerar link → cliente lê identificação da contratada/obra, escopo, preço e impacto de prazo → informa nome e confirma decisão → aplicação atualiza status, receita, recebível e prazo uma única vez.

### Dados e estados

`WorkChangeOrder`: id, workId, title, scope, amount, additionalDays, dueDate, validUntil, status(DRAFT/SHARED/ACCEPTED/REJECTED/CANCELLED), tokenHash único opcional, snapshot JSON opcional, decidedBy opcional, decidedAt opcional, createdAt. O token é aleatório criptográfico e somente seu hash é persistido. Regenerar link revoga o anterior; somente DRAFT/SHARED podem gerar link.

- Compartilhamento guarda snapshot do conteúdo, nome da obra/empresa, valor e impacto. Não expõe margem, custos, histórico interno, dados de outros clientes ou credenciais.
- Decisão exige token não cancelado e não expirado, nome de 2–120 caracteres e consentimento explícito. Aceite e recusa finais são imutáveis. Repetição da mesma decisão retorna estado final sem novo lançamento; decisão contrária retorna conflito.
- Aceite obtém lock na venda e no aditivo, valida limites, incrementa Sale.total, cria parcela e atualiza plannedEndAt, se houver dias adicionais e data-base definida. Sem data-base, rejeita extensão de prazo e orienta corrigir planejamento antes de compartilhar.
- Para venda originalmente à vista sem parcelas, o total anterior passa a ser o valor-base de entrada para preservar a exposição dos recebíveis anteriores quando a primeira parcela de aditivo é criada. Pagamentos existentes permanecem íntegros.
- Cancelar impede nova decisão; não altera aditivo já aceito. Revisão de proposta recusada é novo aditivo, preservando histórico.
- Evento de auditoria em criação, compartilhamento, cancelamento e decisão. Rate limit nos endpoints públicos.

### Endpoints

- GET/POST `/works/:id/change-orders`
- POST `/works/:id/change-orders/:changeOrderId/share`
- POST `/works/:id/change-orders/:changeOrderId/cancel`
- GET `/public/change-orders/:token`
- POST `/public/change-orders/:token/decision` com `{ decision: 'ACCEPTED'|'REJECTED', name, consent: true }`

### Critérios

Aceitar aditivo de R$ 4.800 aumenta contrato e contas a receber exatamente R$ 4.800; repetir requisição mantém valores. Duas decisões concorrentes produzem um único efeito. Recusar/cancelar/expirar nunca cria parcela. Link anterior regenerado não funciona. Snapshot original do orçamento permanece igual.

## 7. Importação, exportação e ativação

- CSV de orçamento de custo da obra: cabeçalho `descricao;valor;etapa`, UTF-8, valores em reais com vírgula decimal, aspas/linhas escapadas suportadas, limite 500 linhas e 1 MB.
- Prévia mostra descrição, centavos interpretados e correspondência da etapa por nome. Etapa desconhecida, nome ambíguo ou linha inválida impede importação inteira; nenhuma criação parcial.
- Usuário pode baixar modelo e exportar orçamento ou custos com status, datas e categoria. Exportação neutraliza fórmula de planilha em campos textuais iniciados por `=`, `+`, `-`, `@`.
- Importação confirma todas as linhas em uma transação e usa chave de requisição para impedir duplicidade por retry. Registra lote em auditoria.
- Modelo inicial de reforma aplica etapas existentes no mecanismo de templates, sem sobrescrever cronograma atual. Não inventa preços/custos.
- Interface móvel 390 px: formulário utilizável, input numérico para valor, upload existente de comprovante, estado de envio, erros recuperáveis, nenhuma confirmação de envio antes da resposta do servidor.
- Não é offline neste lançamento. Falha de rede conserva o preenchimento e permite reenviar com a mesma chave.

## 8. Requisitos não funcionais

Português, BRL, datas no calendário UTC já adotado, acesso por teclado, foco visível, responsividade, status textual além de cor. Rotas públicas sem Bearer nem cache de dados privados. Nenhum dado real em testes locais. Sem emissão de cobrança bancária, e-mail ou WhatsApp automático nesta fase.

Migrações aditivas, sem backfill destrutivo. Registros legados continuam válidos; obras sem orçamento exibem estado vazio e margem baseada apenas nos custos registrados, com aviso de orçamento não definido. Exclusão de etapa referenciada deve preservar custos por `SetNull`, sem apagá-los.

## 9. P1 e P2 — sequência posterior

| Sequência | Feature | Entrega e dependências | Critério de aceite |
|---|---|---|---|
| P1.1 | Pendências e cobrança assistida | Lista de vencidos/decisões; templates de mensagem; envio iniciado pelo usuário | Sem envio involuntário ou cobrança duplicada; status rastreável |
| P1.2 | Portal do cliente | Acesso revogável à obra e apenas evidências explicitamente publicadas | Nenhum custo interno/margem exposto; revogação imediata |
| P1.3 | Diário offline | IndexedDB por identidade, fila com requestKey, anexos com limite e política de conflito | Após desconectar/reconectar, um registro e evidências íntegros; logout isola dados |
| P1.4 | Conciliação/Pix | Escolher provedor, conta de teste, webhook idempotente e extrato | Pagamento confirmado uma única vez; cancelamento e refund conciliáveis |
| P2.1 | Referências SINAPI | Importação versionada por UF/mês, origem e composição preservadas | Atualizar base não muda orçamento histórico; preço sempre identificável |
| P2.2 | OCR de comprovantes | Provedor definido, consentimento, extração proposta com revisão humana | Nenhum lançamento financeiro sem confirmação; campos incertos destacados |
| P2.3 | Compras avançadas | Fornecedor, cotação, pedido, aprovação, entrega e compromisso vinculados | Receber pedido não duplica custo; rastreio pedido → custo → pagamento |

Cada expansão requer PRD complementar de integração e testes de contrato. Não implementar serviços externos com credenciais fictícias ou rotas que apenas simulam conclusão.

## 10. Plano de validação e publicação

1. npm audit na raiz, client e server: zero alertas conhecidos no conjunto instalado.
2. Geração Prisma, migrations em banco limpo, suíte backend completa e cliente test/lint/build.
3. E2E: orçamento→venda→obra→custo→pagamento→caixa; aditivo→link→aceite→parcela→prazo; CSV válido/inválido/retry; permissões; desktop e 390 px.
4. Teste de dump/restore do banco isolado, consultas financeiras e integridade de vínculos após restauração.
5. Revisar diff e separar arquivos pessoais de produto. Enviar a main somente após gates locais; acompanhar CI do mesmo commit.
6. Confirmar deployment Railway e Vercel correspondente, health check e ausência de erros de startup/migration.
7. Conta/organização de teste dedicada em produção: navegar novas seções, registrar dados sintéticos identificáveis, exercer aditivo em link e verificar reflexo financeiro. Limpar dados de teste sem afetar clientes reais.
8. Documentar SHA, deployments, URLs e evidências. Se gate falhar, corrigir antes de marcar entrega concluída.

## 11. Métricas do piloto

Metas propostas: 70% enviam primeiro orçamento em 7 dias; primeira proposta em até 15 minutos com modelo; registro de custo em até 60 segundos; zero duplicidade nos cenários de retry; 60% das empresas ativas na quarta semana. Sem baseline medido ainda. O produto deve priorizar integridade antes de otimizar essas metas.
