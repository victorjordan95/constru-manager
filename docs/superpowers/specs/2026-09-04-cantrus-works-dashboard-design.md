# Cantrus Painel Operacional de Obras

## Objetivo

Dar ao gestor uma leitura rápida do que exige atenção hoje, sem substituir o detalhe da obra: atrasos, obras em andamento e conclusões recentes devem ser visíveis e acionáveis em uma única tela.

## Escopo

Esta extensão adiciona um painel somente de leitura em `/works/dashboard` para os papéis `ADMIN`, `SALES` e `FINANCE`. O painel não introduz estoque, margem, notificações, filtros por período ou novo modelo de dados. A listagem `/works` e o detalhe `/works/:id` continuam sendo as superfícies de busca e edição.

## Alternativas consideradas

### A. Endpoint próprio de dashboard, recomendado

`GET /works/dashboard` calcula contagens e retorna listas curtas já ordenadas no backend. Isso mantém a regra de atraso centralizada, evita carregar todas as obras no navegador e permite evolução sem alterar o contrato da listagem.

### B. Compor o painel usando `GET /works`

Tem menor custo inicial, mas transfere agregação e ordenação para o cliente, carrega registros desnecessários e pode degradar conforme a organização acumula obras. Não será usado.

### C. Nova tabela materializada de indicadores

Pode escalar para relatórios complexos, mas adiciona sincronização, migração e risco de divergência para uma necessidade que ainda é operacional e simples. Fica fora do escopo.

## Contrato de leitura

### Endpoint

`GET /works/dashboard`

Autenticação e escopo seguem o módulo de Obras. A rota deve ser registrada antes de `GET /works/:id` para que `dashboard` não seja interpretado como identificador de obra.

### Resposta

```ts
type WorkDashboardResponse = {
  totals: {
    total: number
    planning: number
    inProgress: number
    overdue: number
    completed: number
  }
  overdue: WorkListItem[]
  inProgress: WorkListItem[]
  completedRecently: WorkListItem[]
}
```

As listas retornam no máximo seis itens por grupo e usam o mesmo shape resumido da listagem para que o cliente possa reutilizar apresentação e navegação.

Semântica dos grupos:

- `total`: todas as obras da organização;
- `planning`: obras em `PLANNING`;
- `inProgress`: obras em `IN_PROGRESS`, ordenadas pelo próximo prazo;
- `overdue`: obras não concluídas/canceladas cujo fim planejado ou próxima etapa esteja vencido, ordenadas pelo vencimento mais antigo;
- `completed`: obras em `COMPLETED`;
- `completedRecently`: até seis obras concluídas mais recentemente, ordenadas por `updatedAt` descendente.

Uma obra pode aparecer em `overdue` e `inProgress` quando estiver em andamento e atrasada. Os totais são independentes e representam o conjunto completo da organização, não apenas as seis linhas exibidas.

## Interface

### Navegação

Adicionar `Painel de obras` ao grupo operacional para `ADMIN`, `SALES` e `FINANCE`. Manter `Obras` como acesso à listagem e `Modelos de obra` somente para `ADMIN`.

### Desktop

1. Cabeçalho com eyebrow “Operação”, título “Painel de obras” e texto curto orientado à decisão.
2. Faixa de números compacta com `Atrasadas`, `Em andamento`, `Planejamento`, `Concluídas` e total, sem gráfico decorativo.
3. Bloco prioritário “Atenção hoje”, ocupando a maior área, com obras atrasadas e prazo/status claramente legíveis. Cada item tem link “Abrir obra”.
4. Blocos secundários “Em andamento” e “Concluídas recentemente”, usando listas compactas e links para os detalhes.
5. Estado vazio específico para cada bloco, com chamada de ação para `/works` quando fizer sentido.

### Mobile

Os blocos empilham na ordem: atenção, andamento, conclusão. Cada linha vira cartão compacto, sem tabela com colunas fixas, e a largura do documento deve permanecer menor ou igual a 390 px. O texto “Atrasada” e a data não dependem somente de cor.

## Direção visual

Registro `product`, estratégia `restrained`, alto contraste e fundo claro. A tela deve parecer uma prancheta operacional digital: pouca ornamentação, ritmo de leitura vertical, prazos e próximos passos com maior contraste tipográfico. Evitar dashboard SaaS genérico, gradientes, gráficos sem decisão associada, cards idênticos em excesso e métricas hero.

Cena de uso: uma pessoa responsável pela operação consulta o painel no início do dia, em um escritório improvisado no canteiro, com pouco tempo para decidir qual obra precisa de contato imediato.

## Segurança e falhas

- A consulta deve usar o `organizationId` da sessão em todas as agregações e relacionamentos.
- `FINANCE` pode consultar o painel, mas não deve receber ações de edição.
- Erros de API exibem mensagem curta e opção de voltar à listagem.
- Falta de obras ou de itens em um grupo é estado vazio válido, não erro.
- O endpoint não deve expor campos adicionais de clientes ou usuários além do shape já utilizado por Obras.

## Critérios de aceitação

- Usuário ADMIN, SALES ou FINANCE abre `/works/dashboard` e vê contagens coerentes com a organização atual.
- Uma obra atrasada aparece no bloco “Atenção hoje”, com motivo textual e link funcional para o detalhe.
- Uma obra em andamento aparece ordenada pelo próximo prazo.
- Uma obra concluída aparece em “Concluídas recentemente” sem controles de mutação para FINANCE.
- Dados de outra organização nunca entram em totais ou listas.
- A rota `/works/dashboard` não é capturada por `/works/:id`.
- A tela não produz overflow horizontal em 390 px.
- O E2E cobre desktop, mobile, isolamento por organização e leitura sem mutações para FINANCE.

## Fora do escopo

- margem, custos realizados, estoque ou compras;
- notificações, e-mail, WhatsApp ou calendário;
- filtros por período e séries históricas;
- edição de obra diretamente no painel;
- redesign das telas já entregues.
