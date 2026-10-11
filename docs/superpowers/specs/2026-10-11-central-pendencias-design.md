# Radar da Obra: central de pendências

Data: 11/10/2026. Estado: implementação autorizada e entregue localmente na branch `codex/radar-da-obra`. Resultados reais em [evidências](../../audit-evidence/central-pendencias-2026-10-11.md).

Revisão 2: atende ao pedido “seja mais criativo”. A central passa a organizar decisões e jornadas de resolução, com briefing, próximas ações e visão por obra. O caminho técnico permanece `/pending`.

## 1. Objetivo e premissas

Responder “o que precisa da minha atenção hoje?” usando os dados de obras e financeiro. O usuário solicitou um plano para a central proposta na conversa: etapas atrasadas, recebimentos vencidos, obras acima do orçamento e comprovantes faltantes.

Premissa de produto: atender a equipe interna de pequenas empresas, com o acesso atual de ADMIN, SALES e FINANCE. O MVP será o Radar da Obra, uma página própria com quatro regras fixas e roteiro de ação. Não exige configurar alertas para começar a usar.

O usuário autorizou a execução desta revisão pelo pedido “implemente”. As propostas da seção “Próximos horizontes” continuam fora do escopo entregue.

## 2. Base técnica conferida

Checkout `C:/freela/constru-manager`, HEAD `09e1c74` consultado em 11/10/2026.

- React 19, TanStack Router, TanStack Query, TypeScript, CSS/tokens existentes.
- Express 5, Prisma 6, PostgreSQL, Zod, Jest; Vitest e Playwright no cliente/E2E.
- `server/src/lib/business-date.ts`: `businessDay()` usa `America/Sao_Paulo` e representa o dia civil em meia-noite UTC.
- `works.utils.ts`: `isStageOverdue()` já verifica prazo e estado da etapa.
- `finance.service.ts`: `getInstallmentStatus()` e `buildSaleReceivables()` já calculam vencimento e saldo. `getReceivables()` aplica limite; a central não pode tratar esse resultado limitado como universo completo.
- `work-commercial.service.ts`: `financialState()` calcula orçamento, previsão por etapa, pagamentos e bloqueios de fechamento. O cálculo será compartilhado, preservando comportamento.
- Entrada e venda à vista têm `dueDate: null` nos recebíveis atuais. Não serão chamadas de vencidas.
- Não há operação atual para vincular comprovante depois da criação do custo. A central precisa dessa pequena extensão para oferecer uma resolução real.
- `SALES` consulta custos de obras, mas não acessa `/finance`. `FINANCE` consulta etapas, mas não as altera nem envia arquivos de obra.

Alterações locais preexistentes em LandingPage e `docs/novas-funcionalidades-cantrus.html` não pertencem a esta entrega.

## 3. Escopo do MVP

Inclui página `/pending`, item “Radar da Obra” junto de “Painel” no menu, briefing factual, até três próximas ações, concentração de problemas por obra, modo foco e consulta completa com filtros/paginação. Inclui vinculação posterior de comprovante para ADMIN/SALES, mantendo as permissões de upload atuais.

Ficam para outro ciclo: envio por e-mail/WhatsApp/push, tarefas manuais, dispensar ou adiar alertas, atribuir novo responsável, histórico próprio de notificações, regras configuráveis, previsões com IA, alerta de vencimento futuro e bloco adicional no dashboard inicial. Não há cron, fila, websocket, tabela de alertas ou nova dependência no MVP.

## 4. Regras de geração e resolução

Os itens são projeções de condições atuais. Não têm botão “marcar como resolvido”: a correção do registro de origem remove a pendência na próxima consulta.

| Tipo | Condição exata | Unidade / identidade estável | Prioridade | Próxima ação |
|---|---|---|---|---|
| `STAGE_OVERDUE` | Obra PLANNING, IN_PROGRESS ou PAUSED; etapa PENDING ou IN_PROGRESS; prazo anterior a `businessDay(now)` | Uma etapa; `STAGE_OVERDUE:<stageId>` | Urgente | ADMIN/SALES: revisar etapa; FINANCE: consultar etapa |
| `RECEIVABLE_OVERDUE` | Parcela com saldo positivo e `getInstallmentStatus(...) === 'OVERDUE'` | Uma parcela; `RECEIVABLE_OVERDUE:<installmentId>` | Urgente | ADMIN/FINANCE: abrir recebível para registrar recebimento |
| `WORK_OVER_BUDGET` | Obra não CANCELLED, sem fechamento financeiro ativo; orçamento atual positivo e previsão atual maior que orçamento | Uma obra; `WORK_OVER_BUDGET:<workId>` | Urgente | Abrir custos e margem |
| `MISSING_RECEIPT` | Custo não CANCELLED, sem `receiptFileId`, em obra não CANCELLED e sem fechamento financeiro ativo | Um custo; `MISSING_RECEIPT:<costId>` | Atenção | ADMIN/SALES: vincular comprovante; FINANCE: consultar custo |

Regras complementares:

- Dia de vencimento igual a hoje não é atraso; ausência de prazo não vira atraso.
- Obras PAUSED continuam exibindo etapas vencidas: pausar não altera o prazo já cadastrado.
- Obra COMPLETED não gera etapa atrasada; pode gerar pendência de custo/comprovante até o fechamento financeiro.
- Recebíveis seguem o financeiro mesmo quando a obra está concluída ou cancelada. Cancelar execução não quita dívida.
- Parcela parcialmente paga mostra apenas `amount - paidAmount`, limitado a zero. Saldo zero não gera item, mesmo se o status gravado estiver antigo.
- Previsão = soma, por `stageId` (incluindo null), do maior entre orçamento da etapa e custos não cancelados da etapa. Reutilizar a fórmula atual. Não somar `paid + committed` como substituto: pagamentos históricos de custos cancelados têm tratamento próprio.
- Obra sem orçamento não gera estouro de orçamento. A falta de orçamento pode virar outra regra em evolução futura.
- Comparar com orçamento atual, não com snapshot da primeira revisão. Revisar orçamento pode retirar o alerta; o histórico de versões continua disponível na obra.
- Uma obra pode ter várias pendências válidas, mas a mesma regra/origem aparece uma única vez.
- A receita do contrato não é necessária: obras independentes também participam.
- Não há timestamp de “primeira detecção”. Exibir prazo ou data do custo, quando houver, e horário de atualização da consulta.

Exemplo: orçamento de R$ 50.000 e previsão de R$ 56.000 gera “Previsão R$ 6.000 acima do orçamento”. Parcela de R$ 2.000 com R$ 500 recebidos gera pendência de R$ 1.500.

## 5. Permissões

| Papel | Acessa central | Etapas | Recebíveis | Orçamento/comprovantes | Ações |
|---|---|---|---|---|---|
| ADMIN | Sim | Sim | Sim | Sim | Conforme rotas existentes |
| SALES | Sim | Sim | Não, inclusive contagens/valores | Sim | Edita etapa, orçamento e vínculo de comprovante; não recebe pagamentos |
| FINANCE | Sim | Sim, consulta | Sim | Sim | Recebimentos; consulta etapa/comprovante; sem upload/vínculo |
| SUPER_ADMIN | Não | Não | Não | Não | Administração da plataforma continua separada |

O servidor elimina categorias não autorizadas antes de produzir lista, totais, pesquisa e paginação. Filtro explícito de tipo proibido retorna 403. `organizationId` vem exclusivamente da sessão validada. A central também passa pelo guard de assinatura ativa.

## 6. Interface

### Direção de produto

Cena de uso: o dono da empreiteira olha o celular na claridade do canteiro antes da primeira ligação do dia; precisa enxergar valores, datas e uma ação sem estudar o sistema. Usar superfície clara, contraste alto, números tabulares e os tokens atuais. Seguir PRODUCT.md: agilidade, linguagem brasileira e experiência por papel. DESIGN.md não existe; preservar os componentes atuais.

A forma visual é uma mesa de trabalho: briefing compacto, fila numerada de ações e quadro por obra. “Radar” descreve a varredura dos problemas; não exige desenhar um círculo animado. Lista e tabela com hierarquia, sem grade de cartões idênticos, score misterioso ou gamificação.

### Briefing do dia

Cabeçalho “Radar da Obra”, data do negócio, atualização e botão “Atualizar”. Síntese por templates sobre o conjunto autorizado e filtrado:

> “Bom dia. Duas etapas passaram do prazo. Há R$ 8.400 em parcelas vencidas e cinco comprovantes para organizar.”

Cumprimento deriva da hora de Brasília. SALES não recebe a frase de parcelas. FINANCE recebe chamada voltada a recebimentos e contexto de obras para consulta. Com filtros, dizer “Com os filtros atuais”. Não inventar mudanças desde ontem ou previsão de impacto.

Indicadores separados: prazo (etapas/maior atraso), recebimento (saldo vencido autorizado), orçamento (obras/excesso previsto) e documentação (comprovantes). Ausência de dado não significa obra saudável.

### Seu próximo movimento

Até três ações do universo autorizado/filtrado, antes da paginação. Uma por contexto de obra; sem obra, por cliente. Considerar somente ações executáveis pelo papel, mantendo consultas no quadro/lista.

| Ação sugerida | Evidência | Primeiro passo |
|---|---|---|
| Revisar a etapa de elétrica | Prazo passou há 4 dias | Abrir etapa |
| Tratar parcela de R$ 3.200 | Saldo ainda não recebido, com vencimento real | Abrir recebível |
| Revisar previsão da Casa Oliveira | Previsão R$ 6.000 acima do orçamento atual | Abrir custos e margem |
| Organizar comprovante da concretagem | Custo sem vínculo, exigido no fechamento | Vincular comprovante |

Cada ação explica sua posição: prioridade e prazo, quando existe, conforme ordem do endpoint. Se existem outros itens do contexto, dizer “Mais 3 pendências nesta obra” e oferecer filtro da obra. Não declarar que o maior valor é sempre o problema mais importante.

Roteiros breves: etapa = conferir prazo/responsável e atualizar; parcela = conferir saldo e registrar somente recebimento confirmado; orçamento = comparar previsão e revisar gastos por etapa; comprovante = escolher/enviar e vincular arquivo. Nenhuma ação é executada ao abrir.

### Modo foco

“Começar pelas próximas ações” apresenta uma missão por vez, com evidência/roteiro, “Abrir registro”, “Próxima ação” e “Voltar ao Radar”. Capturar fila em memória, por sessão de organização/papel/filtros. Navegar à origem e retornar preserva a sessão.

Pular mantém a pendência e os contadores; apenas muda o item exibido nessa sessão. Permitir revisitar pulados. Não cronometrar tarefa nem estimar duração sem dados. Se todos foram percorridos, dizer “Você percorreu as ações desta sessão”, sem afirmar que resolveu todas.

Ao retornar da origem, verificar a condição exata por endpoint individual. Só mostrar “Condição resolvida” se a origem ainda existe e a regra deixou de valer; alvo removido vira “Registro indisponível”. Ausência da primeira página, mudança de filtro ou troca de missão não comprova resolução. Não mover o item em foco durante leitura por causa de refresh; atualizar evidência e avisar mudança.

### Onde os problemas se concentram

Quadro com até seis obras: colunas prazo, saldo de parcelas da obra (autorizado), excesso previsto e comprovantes. Texto/valor além de cor. Ordenar por número de urgências desc, maior atraso desc e ID asc. Informar “6 de N obras com pendências” quando parcial. “Ver esta obra” aplica workId e page=1.

Parcelas sem obra continuam no briefing, ações e lista. Não mostrar obras ausentes como saudáveis nem usar gráfico de saúde universal.

### Consulta completa

Modos “Radar”, “Modo foco” e “Todas as pendências” preservam filtros. Contadores “Urgentes” e “Precisam de atenção” refletem os filtros, não quantidade de obras ou montante global de risco.

Filtros: tipo permitido ao papel, prioridade, obra quando selecionada no quadro e busca por cliente/obra/etapa/custo. Pesquisa com atraso de 300 ms; alterar filtro volta à página 1. Filtros, modo e página ficam na URL. `view=radar|focus|all` é estado de interface, não filtro da API. Opção “Limpar filtros”.

Cada item mostra prioridade por texto/ícone, descrição objetiva, cliente/obra quando disponíveis, prazo e atraso quando aplicáveis, valor com significado explícito e ação principal. Não somar valores de parcela, estouro e comprovante: representam coisas diferentes e podem se sobrepor.

Desktop usa lista com colunas; mobile de 390 px usa cartões, sem rolagem horizontal. A prioridade nunca depende só de cor. Ações por teclado, foco visível, loading, atualização, erro com tentativa novamente e anúncio acessível de resultados.

Estados vazios: “Nenhuma pendência nas regras acompanhadas” sem filtros e “Nenhuma pendência encontrada com estes filtros” quando filtrada. Se o papel só pode consultar itens, o bloco de ações diz “Nenhuma ação direta disponível para seu perfil”. Não afirmar que está tudo em dia quando faltam dados. Falha não pode aparecer como lista vazia; refresh falho preserva dados anteriores com aviso.

## 7. Contrato de consulta

`GET /pending?type=STAGE_OVERDUE&priority=URGENT&q=reforma&page=1&pageSize=25`

- `type` e `priority` opcionais; não usar valor `ALL` na API.
- `q`: trim, até 100 caracteres; comparação sem diferenciar maiúsculas, sobre textos já autorizados.
- `workId` opcional, string 1..100; filtra itens vinculados à obra. Obra de outro tenant/inexistente retorna conjunto vazio, sem confirmar existência.
- `page`: inteiro >= 1, máximo 100000; `pageSize`: inteiro de 1 a 100, padrão 25.
- Campos extras rejeitados por validação estrita. Parâmetros repetidos/array rejeitados.
- Uma consulta captura um único `now`; usa transação `RepeatableRead` para coerência entre origens.
- Resposta inclui `generatedAt`, `businessDate`, `availableTypes`, `summary`, `radar`, `items`, `page`, `pageSize`, `total`, `hasMore`.
- `summary`: `{ total, urgent, attention, byType }`; contém apenas categorias permitidas e conta todo o conjunto filtrado, antes da paginação.
- `items`: identidade estável, tipo, prioridade, título, descrição, cliente/obra opcionais, prazo/data de referência opcionais, atraso em dias opcional, valor em centavos opcional e alvo estruturado da ação.
- `availableTypes` depende do papel, não da existência de registros ou dos filtros.
- `radar` traz indicadores separados, até três missões com evidência/roteiro e até seis obras com contagens por regra. Deriva do universo completo autorizado/filtrado antes de paginar, mesmo se a consulta está na página 5. Todo texto respeita as mesmas permissões.
- Ordem: URGENT antes de ATTENTION; prazo ascendente, com null ao final; tipo ascendente; identidade ascendente. Não usar hora da consulta na ordenação.
- Página fora do intervalo retorna `items: []` mantendo total; cliente permite voltar à primeira página.
- `Cache-Control: private, no-store`. Erro em qualquer origem retorna erro da consulta inteira, nunca totais parciais silenciosos.

A consulta usa seleções pequenas em lote, sem uma chamada HTTP/`getCosts()` por obra. Não reutilizar arrays paginados do financeiro para calcular totais. Não incluir tokens públicos, URL assinada, documento completo, custo de outra empresa ou snapshots de fechamento no payload.

`GET /pending/items/:type/:sourceId` verifica um alvo exato para o modo foco. Mesma autenticação, assinatura ativa, autorização por tipo e tenant. Para origem existente própria: 200 `{state:'OPEN',item}` ou 200 `{state:'RESOLVED',item:null}`. Origem removida/alheia ->404; tipo proibido ->403; inválido ->400. Consulta estreita usa as mesmas regras sem filtros de UI; não infere resolução pelo conjunto paginado.

## 8. Ações e links diretos

- Etapa: `/works/<workId>?stageId=<stageId>` abre Cronograma, destaca/foca a etapa. Edição exige clique explícito e papel autorizado.
- Recebível: `/finance?receivableId=<installmentId>` carrega a parcela exata por endpoint autenticado dedicado, independentemente do mês/filtro/limite da lista atual. Destaca o recebível e oferece o modal atual, sem registrar nada automaticamente.
- Estouro: `/works/<workId>/costs` abre o resumo sem filtros de etapa/categoria/situação que escondam o contexto.
- Comprovante: `/works/<workId>/costs?costId=<costId>&action=receipt` abre a seção de custos, mostra o item e oferece vínculo de comprovante para ADMIN/SALES. FINANCE recebe o mesmo contexto sem controle de vínculo.
- Alvo removido, pago ou resolvido entre a lista e o clique produz mensagem contextual e atualização; não vira nova operação nem erro enganoso de permissão.
- Parâmetros de foco são validados pelo Router. Não tornam IDs confiáveis nem substituem o filtro por organização.

Extensão necessária: `PATCH /works/:id/costs/:costId/receipt`, body `{ receiptFileId: string }`, ADMIN/SALES. Usa lock e guard de fechamento existentes; valida custo e arquivo na mesma obra/organização, exige categoria RECEIPT, rejeita custo cancelado, registra auditoria somente quando o vínculo muda. Repetir o mesmo vínculo é seguro. Não altera valor, pagamentos, visibilidade pública nem estado da obra.

Usar arquivo RECEIPT já enviado ou upload privado atual. Se upload funcionar e o vínculo falhar, manter o arquivo acessível para nova tentativa; não apagá-lo automaticamente. FINANCE pode consultar, mantendo as permissões atuais. Alterar vínculo em obra financeiramente fechada exige reabertura pelo fluxo existente.

## 9. Atualização, desempenho e limites

React Query: chave inclui organização, papel e filtros; `staleTime: 15000`, atualização a cada 60000 ms com página visível, atualização ao foco e botão manual. Não consultar continuamente quando a aba estiver oculta.

Invalidar prefixo `['pending']` depois de alterações de etapa/obra, orçamento, custo, pagamentos/estornos, vínculo/remoção de comprovante, encerramento/reabertura e aceite de orçamento no cliente autenticado. Alterações feitas por outra sessão ou link público chegam pela atualização periódica. Logout/troca de identidade segue a limpeza atual de cache.

MVP calcula o conjunto candidato no servidor e pagina depois das regras. Selecionar somente campos necessários, excluir origens irrelevantes no banco e manter número de consultas independente do número de obras. Medir fixture de 100 obras, 1000 etapas, 2000 custos e 1000 parcelas, com meta de p95 <= 1000 ms em 20 consultas aquecidas no ambiente local documentado. Se exceder, otimizar seleção/agregação antes de publicar; não truncar o universo silenciosamente. Evolução para SQL com paginação no banco depende desse resultado.

Sem migração prevista. Índices existentes cobrem parte das relações; só adicionar índice após medição de consulta que justifique a mudança.

## 10. Critérios de aceite

1. As quatro regras concordam com financeiro e custos atuais, inclusive pagamentos parciais e fuso de Brasília.
2. SALES nunca recebe dado/contador de recebíveis; FINANCE nunca recebe controle de alteração de etapa ou comprovante.
3. Outra organização não interfere em lista, filtros, contagens ou ações.
4. Mais de 100 ocorrências não desaparecem dos totais; paginação não duplica identidade em conjunto estável.
5. Cada link localiza o registro correto; seções colapsadas e filtros antigos não escondem o alvo.
6. Resolver na origem retira o item e atualiza o contador ao retornar à central.
7. Obra sem orçamento/sem venda, custo cancelado, saldo zero e fechamento ativo são tratados pelas regras acima.
8. Erros, estado vazio, keyboard e mobile de 390 px passam por verificação.
9. Builds, testes de domínio/API, lint e jornadas E2E passam no ambiente isolado; testes não usam banco de produção.
10. Briefing, quadro e missões representam o universo completo filtrado, inclusive fora da página 1. Ação não executável pelo papel não aparece como missão.
11. Pular missão não resolve nada; retorno verifica origem exata antes de declarar resolução.

## 10.1. Próximos horizontes

Propostas futuras, fora das tarefas atuais; cada uma terá seu próprio design antes de execução:

- **Amanhã começa hoje:** próximos sete dias de etapas/parcelas por vencer, preparando o trabalho antes do atraso. Sem prever efeito cascata até existirem dependências entre etapas.
- **E se?:** ensaiar uma decisão. “Se entrarem R$ 2.000 desta parcela, restam R$ 1.200 em aberto.” Cenário hipotético explícito, sem criar baixa ou alterar orçamento oficial. Não prometer simulação do caixa completo sem definir suas fontes.
- **Preparar a entrega:** roteiro dos bloqueios reais de encerramento e acesso ao relatório existente, quando a execução estiver concluída.
- **Pedido pronto:** mensagem factual de cobrança ou documento, copiável para envio manual. Copiar não envia; integração de envio é outra entrega.

## 11. Alternativas e sequência

Alternativa A, recomendada: consulta derivada no servidor e página interna. Evita sincronizar uma segunda fonte de verdade e permite entregar as quatro regras juntas.

Alternativa B: tabela de notificações com dispensar/adiar e jobs. Faz sentido quando houver demanda por histórico e preferências; adiciona migração, ciclo de vida e risco de alertas antigos.

Alternativa C: montar tudo no navegador a partir de endpoints atuais. Simples inicialmente, mas paginação/limites existentes geram totais incompletos e multiplicam consultas por obra.

```mermaid
flowchart LR
  A[Obras e etapas] --> C[Consulta por empresa e papel]
  B[Parcelas, custos e orçamento] --> C
  C --> D[Regras e prioridades]
  D --> E[Central de pendências]
  E --> F[Abrir registro de origem]
  F --> G[Corrigir origem]
  G --> C
```

Sequência de entrega: cálculo compartilhado e regras; API segura; resolução de comprovantes; página e navegação; links e atualização; validação completa. Publicação é uma etapa posterior à revisão do plano e à implementação.
