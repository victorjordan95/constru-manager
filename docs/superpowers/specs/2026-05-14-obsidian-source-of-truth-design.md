# Obsidian como Fonte de Verdade do constru-manager

**Data:** 2026-05-14
**Status:** Aprovado

## Problema

Tanto o desenvolvedor quanto o Claude perdem rastreamento das regras de negócio do constru-manager entre sessões. Toda conversa nova exige reexplicar como o sistema funciona. Não existe um lugar único e navegável que responda "como X funciona nesse sistema".

## Solução

Usar o vault Obsidian em `C:\freela\obsidian\constru` (já configurado com wiki-brain) como fonte de verdade de documentação e regras de negócio. O Claude consulta o Graphify no início de cada sessão e atualiza o wiki ao final. O desenvolvedor navega pelo Obsidian para entender o sistema.

## Público

Interno: desenvolvedor + Claude. Não é documentação para usuários finais.

## Estrutura do Vault

```
C:\freela\obsidian\constru\
├── raw/                        # fontes imutáveis (artigos, PDFs, specs externas)
├── log.md                      # log cronológico append-only
└── wiki/
    ├── index.md                # mapa-mór, atualizado automaticamente
    │
    ├── # Índices de domínio (espelham server/src/features/)
    ├── Products.md
    ├── Kits.md
    ├── Quotes.md
    ├── Finance.md
    ├── Auth & Roles.md
    ├── Clients.md
    ├── Organizations.md
    │
    ├── # Páginas atômicas de regras
    ├── Markup Formula.md
    ├── Quote Versioning Rules.md
    ├── Quote Sections Logic.md
    ├── Cash Discount Rule.md
    ├── Installment Logic.md
    ├── Stock Movement Rules.md
    ├── Role Permission Matrix.md
    │
    └── # Arquitetura
        ├── Data Model Overview.md
        ├── API Conventions.md
        └── Tech Stack.md
```

## Formato das Páginas

### Índice de domínio

```markdown
---
tags: [domain, <nome>]
---
# <Nome do Domínio>

Uma frase descrevendo o propósito do domínio.

## Regras de negócio
- [[Regra Atômica A]] — resumo de uma linha
- [[Regra Atômica B]] — resumo de uma linha

## Fluxo principal
Passo 1 → Passo 2 → Passo 3

## Arquivos no código
- `server/src/features/<domínio>/`
- `client/src/features/<domínio>/`
```

### Página atômica de regra

```markdown
---
tags: [rule, <categoria>]
---
# <Nome da Regra>

Definição concisa da regra (1-5 linhas).

Campos no banco / constantes relevantes.

> Decisão: contexto ou motivação quando não for óbvio.
```

### Páginas de arquitetura

Prosa curta + código quando necessário. Sem formato fixo.

## Workflow

### Início de sessão
O Claude consulta automaticamente o Graphify (via instrução no CLAUDE.md global) antes de responder qualquer pergunta sobre o sistema. Para contexto explícito: `"leia a página Quotes antes de começar"`.

### Durante sessão
Ao implementar uma feature nova, o Claude lê a página de domínio correspondente primeiro. Se a feature ainda não existe no wiki, a página vira o spec informal antes de codar.

### Fim de sessão
O wiki-brain instrui o Claude a atualizar páginas afetadas por decisões duráveis (novas regras, mudanças de comportamento, decisões de arquitetura) e logar em `log.md`.

### Fontes externas
Drops em `raw/` + `/wiki-brain ingest <arquivo>` para ingestar conteúdo externo (artigos, specs de cliente, requisitos).

### Rebuild do grafo
Automático a cada 7 dias. Manual via `/wiki-brain rebuild`.

## O que o Claude NÃO atualiza automaticamente

- Decisões tomadas fora do Claude Code (reuniões, mensagens) — ingestar manualmente
- Mudanças no schema feitas antes da adoção do wiki — popular na primeira sessão de cada domínio

## Implementação

A primeira sessão de implementação cria todas as páginas listadas na estrutura acima, populando-as com base no código e schema atual. Nenhuma nova feature do app é necessária — tudo é conteúdo no vault Obsidian existente.

### Páginas a criar (por prioridade)

1. **Arquitetura** — Tech Stack, Data Model Overview, API Conventions
2. **Domínios core** — Products, Quotes, Finance (os mais complexos)
3. **Regras atômicas** — Markup Formula, Quote Versioning Rules, Installment Logic, Role Permission Matrix
4. **Domínios secundários** — Kits, Clients, Organizations, Auth & Roles
5. **Regras atômicas secundárias** — Quote Sections Logic, Cash Discount Rule, Stock Movement Rules
