# Livro caixa, responsividade e impressão — Design Spec

**Data:** 2026-08-24  
**Status:** Aprovado para implementação

## Objetivo

Tornar o Constru Manager utilizável em telas móveis sem compressão ou rolagem horizontal, criar uma sessão de Livro caixa com lançamentos manuais e oferecer uma ação de impressão para a tela atual.

## Escopo

1. Corrigir o shell autenticado para que a sidebar vire um menu móvel e o conteúdo tenha largura mínima zero.
2. Padronizar tabelas da aplicação para se transformarem em registros empilhados no mobile.
3. Ajustar especificamente a tela de detalhe de orçamento, incluindo o grid de versões/margem, ações e cláusulas.
4. Criar Livro caixa para lançamentos manuais de entradas e saídas, histórico filtrável e totais.
5. Incorporar lançamentos manuais ao saldo, fluxo de caixa e DRE.
6. Adicionar impressão da tela atual com estilos próprios para papel.

## Não escopo

- Não haverá conciliação bancária, importação OFX/CSV ou integração bancária.
- Lançamentos automáticos originados de parcelas e despesas continuarão sendo gerados pelo fluxo existente.
- Lançamentos automáticos não serão editáveis nem excluíveis pela tela de Livro caixa.
- Não será introduzida uma nova biblioteca de tabela ou de impressão.

## Arquitetura

### Backend e persistência

`CashTransaction` passará a ter `organizationId`, `category` e uma relação direta com `Organization`. O campo `origin` continuará identificando a origem e receberá o valor `MANUAL` para novos lançamentos. Os registros automáticos também receberão o `organizationId` no momento da criação.

Uma migração preencherá `organizationId` dos registros históricos usando a organização da parcela ou da despesa relacionada e criará o índice necessário. Lançamentos manuais terão `installmentId` e `expenseLogId` nulos.

Todos os cálculos financeiros que hoje filtram transações apenas pelas relações de parcela/despesa passarão a considerar a organização diretamente. Assim, saldo, resumo mensal, fluxo de caixa e DRE incluirão lançamentos manuais sem abrir dados entre organizações.

### API do Livro caixa

Todas as rotas serão protegidas por autenticação e pelas roles `ADMIN` e `FINANCE`.

`GET /finance/transactions`

- Query opcional: `from` e `to` em `YYYY-MM-DD`, `type` (`INCOME` ou `EXPENSE`) e `origin` (`MANUAL`, `INSTALLMENT` ou `FIXED_EXPENSE`).
- Retorna os lançamentos da organização ordenados por data decrescente e, em empate, por criação decrescente.
- Cada item contém `id`, `type`, `amount`, `date`, `origin`, `description`, `category` e `editable`.

`POST /finance/transactions`

- Aceita somente lançamento manual.
- Body: `{ type, amount, date, description, category }`.
- `amount` é inteiro positivo em centavos; `description` é obrigatório; `category` é opcional; `date` aceita data ISO válida.
- Retorna o registro criado.

`PUT /finance/transactions/:id`

- Atualiza somente registros com `origin = MANUAL` pertencentes à organização.
- Usa o mesmo formato do POST.
- Retorna `404` para registro inexistente e `400` para registro automático.

`DELETE /finance/transactions/:id`

- Remove somente registros manuais pertencentes à organização.
- Retorna `204` em caso de sucesso, `404` para registro inexistente e `400` para registro automático.

### Frontend do Livro caixa

Será criada a rota `/cash-book`, acessível pelo item “Livro caixa” dentro de “Financeiro”. A página terá:

- Cabeçalho com título, período inicial/final, filtro de tipo e botão “Novo lançamento”.
- Resumo visual de entradas, saídas e saldo do período filtrado.
- Tabela responsiva com data, descrição, categoria, origem, entrada, saída e ações.
- Formulário reutilizável para criar/editar lançamento manual.
- Confirmação antes de excluir lançamento manual.
- Estado vazio orientando a criar o primeiro lançamento.
- Ação de impressão da visão filtrada.

O saldo da página será calculado como `entradas - saídas` no período mostrado. O saldo geral e os demais relatórios continuarão usando a fórmula de saldo de abertura mais todas as transações da organização.

### Responsividade

O breakpoint principal será `768px`, mantendo o comportamento desktop existente a partir desse tamanho.

No mobile:

- A sidebar será um drawer fixo aberto pelo botão hambúrguer.
- O `main` terá `min-width: 0`, largura total e espaçamento reduzido.
- Grids e layouts de duas colunas usarão uma coluna.
- Cabeçalhos, grupos de ações e formulários poderão quebrar linha.
- Textos longos usarão quebra segura (`overflow-wrap`) sem expandir o viewport.
- Tabelas marcadas como responsivas serão renderizadas como cards de linha; cada célula exibirá seu rótulo via `data-label`. Não será usada rolagem horizontal como solução padrão.
- A tela de orçamento terá grid `minmax(0, 1fr)` no desktop e uma coluna no mobile; o card de margem ficará abaixo do conteúdo principal.

Será criado um padrão visual compartilhado em CSS e aplicado às tabelas existentes que fazem parte das telas autenticadas. A aparência seguirá os tokens atuais: navy da marca, superfícies brancas, bordas neutras e estados verde/vermelho já utilizados.

### Impressão

Será criado um componente compartilhado `PrintButton` que chama `window.print()` e fica disponível no shell autenticado. A impressão da tela atual usará `@media print` para:

- ocultar sidebar, topbar, backdrop, botões, filtros e ações destrutivas;
- remover fundos do shell e deixar a área de conteúdo branca;
- preservar cabeçalhos e dados de tabelas;
- evitar cortes de linhas e permitir quebra de página entre blocos;
- imprimir Livro caixa, financeiro, DRE, orçamentos e demais telas tabulares a partir do mesmo mecanismo.

## Tratamento de erros

- Erros de validação do Livro caixa serão mostrados no formulário sem perder os dados preenchidos.
- Falhas de carregamento ou mutação usarão o padrão de feedback já existente via toaster/estado de erro.
- Ações de edição e exclusão ficarão desabilitadas enquanto a mutação estiver em andamento.
- O backend validará organização, tipo, valor, data e origem; não confiará no `origin` recebido pelo cliente.

## Critérios de aceite

1. Em viewport de 390px, nenhuma rota autenticada apresenta `document.documentElement.scrollWidth` maior que `window.innerWidth` por causa do shell ou de tabelas.
2. Em viewport de 390px, a sidebar não reduz o conteúdo; o menu abre e fecha pelo hambúrguer e fecha após navegação.
3. O detalhe de orçamento empilha suas colunas no mobile e mantém versão, margem e cláusulas acessíveis.
4. Usuário `ADMIN` ou `FINANCE` consegue criar, editar, listar, filtrar e excluir lançamentos manuais.
5. Usuário não consegue alterar ou excluir transações automáticas.
6. Lançamentos manuais aparecem no Livro caixa, saldo, fluxo de caixa e DRE.
7. O botão “Imprimir” abre a impressão da tela atual sem sidebar, controles ou botões de ação.
8. O backend possui testes cobrindo isolamento por organização, validação e proteção de transações automáticas.
9. O cliente passa em `npm run build`, `npm run lint` e testes disponíveis; os testes mobile do fluxo principal passam em viewport estreita.

## Verificação

- Testes unitários e de rota do servidor para CRUD manual e agregações financeiras.
- Testes do cliente para formatação/transformação dos lançamentos e estado do formulário quando houver cobertura existente aplicável.
- Playwright para menu mobile, ausência de overflow horizontal, Livro caixa e impressão via media `print`.
- Build e lint do cliente e testes do servidor antes da entrega.
