<div align="center">
  <img src="artifacts/identidade-visual/09-entrega-identidade-visual/brand-assets/cantrus-app-icon-512.svg" width="112" alt="Símbolo Cantrus" />
  <h1>Cantrus</h1>
  <p><strong>A obra sobe. O caixa acompanha.</strong></p>
  <p>Gestão de obras para quem precisa saber quanto cada obra vai deixar no caixa, enquanto ela acontece.</p>

  <p>
    <a href="https://github.com/victorjordan95/constru-manager/actions"><img src="https://img.shields.io/github/actions/workflow/status/victorjordan95/constru-manager/ci.yml?label=CI&style=flat-square" alt="CI" /></a>
    <img src="https://img.shields.io/badge/Node.js-22%2B-0E1F39?style=flat-square" alt="Node.js 22 ou superior" />
    <img src="https://img.shields.io/badge/React%20%2B%20Vite-8C2F1B?style=flat-square" alt="React e Vite" />
    <img src="https://img.shields.io/badge/Prisma%20%2B%20PostgreSQL-1B3356?style=flat-square" alt="Prisma e PostgreSQL" />
  </p>
</div>

<p align="center">
  <img src="artifacts/identidade-visual/09-entrega-identidade-visual/aplicacoes-mockups.svg" alt="Aplicações da identidade visual Cantrus: cartão, assinatura de e-mail, capa de orçamento e placa de obra" />
</p>

## O problema

Orçamento em uma planilha. Despesa em um caderno. Aditivo no WhatsApp. O resultado aparece quando a obra termina, quando já não dá para corrigir.

O Cantrus coloca **orçamento, obra e financeiro no mesmo lugar** para construtoras e empreiteiros tomarem decisões antes do prejuízo.

> **Pare de perder dinheiro no ~~achismo~~.**

## O que o Cantrus organiza

| Área | O que fica visível |
| --- | --- |
| **Orçamentos** | composição, aprovação, validade, aditivos e link público para o cliente |
| **Obras** | etapas, cronograma, diário, anexos e previsto contra realizado |
| **Financeiro** | livro caixa, DRE, parcelas, despesas, recebimentos e Pix |
| **Portal do cliente** | progresso da obra, etapas e pagamentos em uma leitura simples |
| **Equipe** | clientes, produtos, kits, papéis e permissões por organização |

## A linguagem visual: Tinta e Tijolo

O Cantrus não usa um visual genérico de SaaS e não tenta parecer um ERP pesado. A identidade parte do produto real:

- **Tijolo** marca progresso, orgulho e momentos de marca.
- **Navy** indica ação, link, seleção e foco dentro do app.
- **Tracejado** é o previsto; **sólido** é o realizado; **meio preenchido** é o andamento.
- **Archivo condensada** transforma números, etapas e headlines em protagonistas.
- **Juntas de alvenaria** e **grade de planta** conectam a tela ao canteiro sem recorrer a clichês.

<p align="center">
  <img src="artifacts/identidade-visual/09-entrega-identidade-visual/brand-assets/cantrus-logo-horizontal.svg" width="360" alt="Logo horizontal Cantrus" />
</p>

### Um símbolo com uma ideia simples

O símbolo é um **L de parede/esquadro** seguido por cinco blocos ainda por construir. A parte sólida é o que já virou obra; a continuação pontilhada é o próximo avanço.

## Pacote de identidade visual

Esta entrega transforma a linguagem já existente no produto em um sistema utilizável por produto, marketing, vendas e conteúdo.

| Entrega | Conteúdo |
| --- | --- |
| [Manual de identidade](artifacts/identidade-visual/09-entrega-identidade-visual/manual-identidade-visual.md) | conceito, símbolo, paleta, Archivo, grafismos, iconografia, voz, movimento e aplicações |
| [Instagram @cantrus](artifacts/identidade-visual/09-entrega-identidade-visual/instagram-cantrus.md) | estratégia, bio, destaques, templates, grid de lançamento, calendário de 30 dias e 10 legendas |
| [Brand assets](artifacts/identidade-visual/09-entrega-identidade-visual/brand-assets/README.md) | logos, símbolo, favicon, ícones PWA, avatar e PNGs prontos |
| [Templates sociais](artifacts/identidade-visual/09-entrega-identidade-visual/social-templates/README.md) | manifesto, dado, carrossel e story em SVG editável |
| [Prancha de aplicações](artifacts/identidade-visual/09-entrega-identidade-visual/aplicacoes-mockups.svg) | cartão, assinatura de e-mail, capa de orçamento e placa de obra |
| [Prompts de imagem](artifacts/identidade-visual/09-entrega-identidade-visual/prompts-imagem.md) | fotografia documental e ilustrações coerentes com a marca |

## Stack

- **Frontend:** React, Vite, TypeScript e CSS modular.
- **Backend:** Node.js, Express, Prisma e PostgreSQL.
- **Qualidade:** Vitest, Playwright, ESLint e testes de integração.
- **Operação:** Docker para PostgreSQL/E2E e deploy separado de client e server.

## Comece localmente

### Pré-requisitos

- Node.js 22 ou superior;
- npm;
- PostgreSQL local ou Docker Desktop;
- Docker Desktop iniciado para a suíte E2E.

### Verificação rápida

```powershell
Push-Location server
npm ci
npx prisma generate
Pop-Location

Push-Location client
npm ci
npm run lint
npm run test
npm run build
Pop-Location
```

Para banco, migrations, seed, rotas, integração e E2E, consulte [`docs/GUIA_DE_USO.md`](docs/GUIA_DE_USO.md).

## Estrutura do repositório

```text
client/                         aplicação React + Vite
server/                         API Express + Prisma
e2e/                            suíte Playwright e cenários de integração
docs/                           guias, decisões e planos de implementação
artifacts/identidade-visual/    fontes e pacote final da identidade Cantrus
```

## Princípios de produto

1. **Números são cidadãos de primeira classe.** Valores, quantidades e datas mandam no layout.
2. **Velocidade antes de cerimônia.** A tela já deve estar pronta para operar.
3. **Profissional, não corporativo.** Robusto para o canteiro e claro o bastante para mostrar ao cliente.
4. **Cada papel vê o que é dele.** Administração, vendas e financeiro têm necessidades diferentes.
5. **Brasil primeiro.** BRL, CPF/CNPJ, português e datas brasileiras são o padrão.

## Documentação

- [`docs/GUIA_DE_USO.md`](docs/GUIA_DE_USO.md) — setup e operação local;
- [`PRODUCT.md`](PRODUCT.md) — visão e requisitos do produto;
- [`docs/superpowers/specs/`](docs/superpowers/specs/) — decisões arquiteturais;
- [`docs/superpowers/plans/`](docs/superpowers/plans/) — planos de implementação;
- [Manual de identidade visual](artifacts/identidade-visual/09-entrega-identidade-visual/manual-identidade-visual.md) — sistema visual completo.

## Status

O Cantrus está em evolução contínua. Novos fluxos devem respeitar os dois registros visuais: **marca saturada** para landing, acesso, portal e páginas públicas; **produto contido** para o app logado.

## Licença

Consulte o mantenedor do repositório antes de redistribuir o código ou os ativos da marca.

<div align="center">
  <br />
  <sub><strong>Cantrus</strong> · gestão de obras para quem vive de prazo, custo e caixa.</sub>
</div>
