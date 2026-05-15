# Landing Page — Cantrus

**Date:** 2026-05-15
**Project:** constru-manager
**Scope:** Landing page institucional (rota `/`) no frontend React/Vite existente

---

## Contexto

O sistema precisa de uma landing page pública de apresentação, acessível antes do login. O objetivo é institucional/vitrine — apresentar o produto para visitantes sem ação direta de cadastro. Contato via WhatsApp ou email.

---

## Identidade Visual

| Atributo | Valor |
|----------|-------|
| **Nome do produto** | Cantrus |
| **Estilo** | Dark & Premium |
| **Cor de fundo** | `#111111` / `#0f0f0f` |
| **Cor de acento** | `#f59e0b` (amarelo/dourado) |
| **Tipografia** | Herança do sistema (sans-serif, peso 900 para títulos) |
| **Referências** | Linear, Vercel — produtos B2B tech premium |

---

## Mensagem Central

> **"Pare de perder dinheiro no achismo. Gerencie obras, orçamentos e financeiro como um profissional."**

**Por que funciona:** nomeia a dor que o público já sente (perda de controle/dinheiro) e promete a transformação aspiracional (profissionalismo). Público-alvo: construtoras pequenas/médias, empreiteiros e profissionais autônomos do setor.

---

## Estrutura de Seções

### 1. Navbar
- Logo "CANTRUS" (esquerda)
- Links âncora: Funcionalidades · Como funciona (centro/direita)
- Botão "Entrar →" em amarelo (leva para `/login`)

### 2. Hero
- Label superior: "Gestão para construção civil"
- Headline: *"Pare de perder dinheiro no achismo."*
- Subheadline em amarelo: *"Gerencie obras como um profissional."*
- Body: *"Orçamentos, financeiro e estoque num sistema feito para quem vive na obra."*
- CTAs: **"Falar pelo WhatsApp"** (primário, amarelo) + **"Ver funcionalidades ↓"** (secundário, ghost)
- Fundo: gradiente escuro `#111` → `#1a1500`

### 3. Problema — "Você reconhece isso?"
- 4 cards com dores específicas do setor:
  - ❌ Orçamento feito no Excel ou no caderno
  - ❌ Não sabe se a obra deu lucro ou prejuízo
  - ❌ Controle de estoque no WhatsApp
  - ❌ Financeiro misturado com conta pessoal
- Grid 2×2, fundo `#0f0f0f`

### 4. Funcionalidades — "O que o Cantrus faz"
- 5 cards em grid 3+2:
  1. **Orçamentos** — monte orçamentos profissionais com produtos, kits e mão de obra
  2. **Financeiro** — fluxo de caixa, DRE e despesas fixas em tempo real
  3. **Estoque** — controle de materiais com baixa automática ao aprovar orçamento
  4. **Clientes** — histórico de orçamentos e relacionamento com cada cliente
  5. **Multi-usuário** — vendas, financeiro e administração com acessos separados
- Top border amarela nos 3 cards principais, cinza nos demais

### 5. Como funciona
- 3 passos numerados (círculos amarelos):
  1. Cadastre sua empresa
  2. Cadastre produtos e kits
  3. Crie orçamentos e gerencie
- Layout horizontal (flex)

### 6. CTA Final
- Headline: *"Pronto para parar de perder dinheiro?"*
- Subtítulo: *"Fale com a gente e veja o Cantrus em ação."*
- Botão: **"Entrar em contato →"**
- Fundo: gradiente `#111` → `#1a1500`

### 7. Footer
- Logo CANTRUS (esquerda)
- Copyright (direita)
- Fundo `#0a0a0a`

---

## Decisões Técnicas

- **Localização:** nova rota pública `/` no frontend Vite/React existente (`client/src/`)
- **Componente:** `client/src/pages/LandingPage.tsx`
- **Roteamento:** a rota `/` deve ser pública (sem `PrivateRoute`); `/login` e rotas do app permanecem protegidas
- **Estilo:** SCSS — projeto usa Sass (`sass ^1.99`); criar `LandingPage.module.scss` seguindo o padrão dos demais módulos
- **CTA de contato:** link `href="https://wa.me/..."` — número a ser definido pelo usuário antes do deploy
- **Responsividade:** mobile-first; grid de funcionalidades colapsa para 1 coluna em telas < 768px; grid de problemas colapsa para 1 coluna em telas < 480px

---

## SEO

### Estratégia
Prerender estático da rota `/` no build — garante indexação imediata sem depender do crawler JS do Google. Rotas do app autenticado não são afetadas.

### Implementação
- **`vite-plugin-prerender`** — gera `index.html` estático para `/` durante `vite build`
- **`react-helmet-async`** — injeção de meta tags dinâmicas no componente `LandingPage`
- **HTML semântico** — um único `<h1>` na headline do Hero; seções com `<section>` e `aria-label`; hierarquia correta de headings (`h2` para títulos de seções, `h3` para cards)

### Meta tags a implementar
```html
<title>Cantrus — Gestão de Obras para Construção Civil</title>
<meta name="description" content="Gerencie orçamentos, financeiro e estoque da sua construtora num só lugar. Pare de perder dinheiro no achismo." />

<!-- Open Graph -->
<meta property="og:title" content="Cantrus — Gestão de Obras" />
<meta property="og:description" content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil." />
<meta property="og:type" content="website" />

<!-- Twitter Card -->
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="Cantrus — Gestão de Obras" />
<meta name="twitter:description" content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil." />
```

---

## Fora do Escopo

- Formulário de captura de leads
- Cadastro direto pelo site
- Blog ou páginas extras
- Animações complexas (scroll animations, etc.)
- Integração com analytics (pode ser adicionado depois)
- og:image / Twitter image (pode ser adicionado quando houver screenshot ou logo final)
