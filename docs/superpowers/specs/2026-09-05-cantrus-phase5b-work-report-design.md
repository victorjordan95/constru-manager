# Cantrus Fase 5B, relatório da obra em PDF

## Objetivo

Permitir que qualquer usuário autorizado que consiga consultar uma obra baixe um relatório operacional em PDF a partir da tela de detalhes. O relatório deve reunir, em um artefato compartilhável e legível, a situação financeira e operacional da execução sem exigir uma nova chamada ou migration no backend.

## Escopo aprovado

- Adicionar o botão `Baixar relatório` ao cabeçalho de `WorkDetailPage`.
- Gerar o PDF no navegador com o `jsPDF` já usado pelos orçamentos.
- Incluir nome da obra, cliente, número do orçamento, status, progresso, valores, responsável, endereço, datas planejadas, etapas, diário, observações, arquivos e histórico.
- Exibir metadados dos arquivos, mas não embutir imagens ou fazer novos downloads de assets privados nesta primeira versão.
- Usar português do Brasil, datas em formato brasileiro e valores em BRL.
- Mostrar estado de carregamento no botão e feedback por toast em sucesso ou erro.
- Não criar endpoint, alteração de schema, migration ou variável de ambiente.

## Decisões de produto e UX

O relatório é uma fotografia do estado carregado na tela. Isso mantém a ação rápida e evita que a exportação dependa de uma segunda leitura dos dados ou de permissões especiais. O botão aparece para ADMIN, SALES e FINANCE, pois todos os papéis que já têm leitura autorizada da obra podem precisar compartilhar o acompanhamento.

O cabeçalho do documento usa a mesma linguagem visual do PDF de orçamento: azul institucional, hierarquia tipográfica simples e separadores discretos. Cada bloco tem um título claro e apresenta uma mensagem curta quando não há dados. O conteúdo usa paginação automática para evitar corte de texto em etapas, diário ou observações longas.

Arquivos e fotos são listados por nome, categoria, tamanho e data. Os binários não são incorporados porque as URLs são protegidas, podem exigir autenticação e não são necessárias para o primeiro relatório operacional.

## Arquitetura

`client/src/features/works/workReportPdf.ts` concentra a transformação do `WorkDetail` em um documento `jsPDF` e define o nome seguro do arquivo. A página continua responsável apenas pelo estado da ação, importação sob demanda, salvamento do documento e feedback ao usuário.

O gerador não altera estado do servidor. A única operação externa é o download iniciado pelo navegador quando o usuário aciona o botão.

## Critérios de aceite

1. O botão existe na tela de detalhe para usuários com leitura da obra.
2. Enquanto o PDF é criado, o botão fica desabilitado e informa que está gerando.
3. O download usa um nome previsível no formato `relatorio-obra-<slug>.pdf`.
4. O PDF contém os blocos de identificação, resumo, cronograma, diário, observações, arquivos e histórico.
5. Textos longos são quebrados e continuam no documento sem ultrapassar a área útil da página.
6. Dados nulos ou coleções vazias resultam em `Não definido`, `Sem data` ou mensagem de ausência, sem lançar erro.
7. A falha de geração informa o usuário por toast e libera o botão para nova tentativa.
8. O comportamento não introduz overflow na largura de 390px.

## Verificação

- Teste unitário do nome do arquivo e da montagem dos dados visíveis no PDF.
- E2E autenticado confirmando o download e o nome sugerido do arquivo.
- Testes atuais do client, build e lint.
- Detector do Impeccable no componente e no CSS alterados.
