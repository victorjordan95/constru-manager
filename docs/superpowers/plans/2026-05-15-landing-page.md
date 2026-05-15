# Landing Page — Cantrus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar uma landing page pública institucional para o Cantrus na rota `/`, com identidade dark & premium, SEO com `react-helmet-async` e prerender estático via `@prerenderer/plugin-vite`.

**Architecture:** A rota `/` passa a ser pública (sob `rootRoute`); a rota autenticada atual `/` move para `/home`. A `LandingPage` é um componente React estático estilizado com CSS scoped por atributo `data-page="landing"`. O prerender gera o HTML estático de `/` no `vite build` via puppeteer headless.

**Tech Stack:** React 19, Vite 8, @tanstack/react-router v1, react-helmet-async, @prerenderer/plugin-vite, @prerenderer/renderer-puppeteer, CSS (global file, scoped por atributo)

---

## File Map

| Ação | Arquivo |
|------|---------|
| Criar | `client/src/pages/LandingPage.tsx` |
| Criar | `client/src/pages/LandingPage.css` |
| Modificar | `client/src/router/index.tsx` |
| Modificar | `client/src/features/auth/LoginPage.tsx` |
| Modificar | `client/src/App.tsx` |
| Modificar | `client/vite.config.ts` |
| Modificar | `client/package.json` |

---

## Task 1: Instalar dependências

**Files:**
- Modify: `client/package.json`

- [ ] **Step 1: Instalar react-helmet-async e pacotes de prerender**

```bash
cd client
npm install react-helmet-async
npm install --save-dev @prerenderer/plugin-vite @prerenderer/renderer-puppeteer
```

- [ ] **Step 2: Verificar instalação**

```bash
node -e "require('./node_modules/react-helmet-async/package.json') && console.log('ok')"
```

Expected: `ok`

- [ ] **Step 3: Commit**

```bash
cd ..
git add client/package.json client/package-lock.json
git commit -m "feat(landing): install react-helmet-async and prerender deps"
```

---

## Task 2: Ajustes de roteamento

**Files:**
- Modify: `client/src/router/index.tsx`
- Modify: `client/src/features/auth/LoginPage.tsx`

A rota `/` deixa de ser filha de `authenticatedRoute` e passa a ser uma rota pública sob `rootRoute`. A rota autenticada de boas-vindas move para `/home`.

- [ ] **Step 1: Abrir `client/src/router/index.tsx` e adicionar o import da LandingPage no topo (após os imports existentes)**

```tsx
import { LandingPage } from '@/pages/LandingPage'
```

- [ ] **Step 2: Adicionar `landingRoute` como rota pública sob `rootRoute` (adicionar após `loginRoute`)**

```tsx
const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
})
```

- [ ] **Step 3: Renomear `indexRoute` para `homeRoute` e mudar o path de `'/'` para `'/home'`**

Localizar:
```tsx
const indexRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/',
  component: () => (
    <div>
      <h1 style={{ fontSize: '1.5rem', color: 'var(--color-neutral-900)' }}>
        Bem-vindo ao Constru Manager
      </h1>
      <p style={{ color: 'var(--color-neutral-600)' }}>Selecione um item no menu lateral.</p>
    </div>
  ),
})
```

Substituir por:
```tsx
const homeRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/home',
  component: () => (
    <div>
      <h1 style={{ fontSize: '1.5rem', color: 'var(--color-neutral-900)' }}>
        Bem-vindo ao Cantrus
      </h1>
      <p style={{ color: 'var(--color-neutral-600)' }}>Selecione um item no menu lateral.</p>
    </div>
  ),
})
```

- [ ] **Step 4: Atualizar `routeTree` — adicionar `landingRoute` e trocar `indexRoute` por `homeRoute`**

Localizar:
```tsx
const routeTree = rootRoute.addChildren([
  loginRoute,
  authenticatedRoute.addChildren([
    indexRoute,
```

Substituir por:
```tsx
const routeTree = rootRoute.addChildren([
  loginRoute,
  landingRoute,
  authenticatedRoute.addChildren([
    homeRoute,
```

- [ ] **Step 5: Atualizar `LoginPage.tsx` — mudar o navigate de `'/'` para `'/home'` e o título de "Constru Manager" para "Cantrus"**

Localizar em `client/src/features/auth/LoginPage.tsx`:
```tsx
void navigate({ to: '/' })
```
Substituir por:
```tsx
void navigate({ to: '/home' })
```

Localizar:
```tsx
Constru Manager
```
Substituir por:
```tsx
Cantrus
```

- [ ] **Step 6: Build de verificação de tipos**

```bash
cd client && npm run build 2>&1 | tail -20
```

Expected: sem erros de TypeScript. (Erro de "LandingPage not found" é esperado — será criada na Task 3.)

- [ ] **Step 7: Commit**

```bash
cd ..
git add client/src/router/index.tsx client/src/features/auth/LoginPage.tsx
git commit -m "feat(landing): add public / route and move authenticated home to /home"
```

---

## Task 3: Criar o componente LandingPage

**Files:**
- Create: `client/src/pages/LandingPage.tsx`

- [ ] **Step 1: Criar o arquivo `client/src/pages/LandingPage.tsx`**

```tsx
import './LandingPage.css'

export function LandingPage() {
  return (
    <div data-page="landing">
      {/* Navbar */}
      <nav className="lp-nav">
        <span className="lp-nav__logo">CANTRUS</span>
        <div className="lp-nav__links">
          <a href="#features">Funcionalidades</a>
          <a href="#how">Como funciona</a>
          <a href="/login" className="lp-nav__cta">Entrar →</a>
        </div>
      </nav>

      {/* Hero */}
      <section className="lp-hero" aria-label="Apresentação">
        <span className="lp-hero__label">Gestão para construção civil</span>
        <h1 className="lp-hero__headline">Pare de perder dinheiro no achismo.</h1>
        <p className="lp-hero__sub">Gerencie obras como um profissional.</p>
        <p className="lp-hero__body">
          Orçamentos, financeiro e estoque num sistema feito para quem vive na obra.
        </p>
        <div className="lp-hero__actions">
          <a
            href="https://wa.me/5500000000000"
            className="lp-btn lp-btn--primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Falar pelo WhatsApp
          </a>
          <a href="#features" className="lp-btn lp-btn--ghost">Ver funcionalidades ↓</a>
        </div>
      </section>

      {/* Problema */}
      <section className="lp-problem" aria-label="Problemas do setor">
        <h2 className="lp-section-label">Você reconhece isso?</h2>
        <div className="lp-problem__grid">
          <div className="lp-problem__card">❌ Orçamento feito no Excel ou no caderno</div>
          <div className="lp-problem__card">❌ Não sabe se a obra deu lucro ou prejuízo</div>
          <div className="lp-problem__card">❌ Controle de estoque no WhatsApp</div>
          <div className="lp-problem__card">❌ Financeiro misturado com conta pessoal</div>
        </div>
      </section>

      {/* Funcionalidades */}
      <section className="lp-features" id="features" aria-label="Funcionalidades">
        <h2 className="lp-section-label">O que o Cantrus faz</h2>
        <div className="lp-features__grid">
          <div className="lp-feature-card lp-feature-card--highlight">
            <span className="lp-feature-card__icon">📋</span>
            <h3>Orçamentos</h3>
            <p>Monte orçamentos profissionais com produtos, kits e mão de obra</p>
          </div>
          <div className="lp-feature-card lp-feature-card--highlight">
            <span className="lp-feature-card__icon">💰</span>
            <h3>Financeiro</h3>
            <p>Fluxo de caixa, DRE e despesas fixas em tempo real</p>
          </div>
          <div className="lp-feature-card lp-feature-card--highlight">
            <span className="lp-feature-card__icon">📦</span>
            <h3>Estoque</h3>
            <p>Controle de materiais com baixa automática ao aprovar orçamento</p>
          </div>
          <div className="lp-feature-card">
            <span className="lp-feature-card__icon">👥</span>
            <h3>Clientes</h3>
            <p>Histórico de orçamentos e relacionamento com cada cliente</p>
          </div>
          <div className="lp-feature-card">
            <span className="lp-feature-card__icon">🏢</span>
            <h3>Multi-usuário</h3>
            <p>Vendas, financeiro e administração com acessos separados</p>
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section className="lp-how" id="how" aria-label="Como funciona">
        <h2 className="lp-section-label">Como funciona</h2>
        <div className="lp-how__steps">
          <div className="lp-step">
            <div className="lp-step__number">1</div>
            <h3>Cadastre sua empresa</h3>
            <p>Crie sua conta em minutos</p>
          </div>
          <div className="lp-step">
            <div className="lp-step__number">2</div>
            <h3>Cadastre produtos e kits</h3>
            <p>Monte sua lista de materiais e serviços</p>
          </div>
          <div className="lp-step">
            <div className="lp-step__number">3</div>
            <h3>Crie orçamentos e gerencie</h3>
            <p>Do primeiro orçamento ao financeiro</p>
          </div>
        </div>
      </section>

      {/* CTA Final */}
      <section className="lp-cta" aria-label="Contato">
        <h2 className="lp-cta__headline">Pronto para parar de perder dinheiro?</h2>
        <p className="lp-cta__sub">Fale com a gente e veja o Cantrus em ação.</p>
        <a
          href="https://wa.me/5500000000000"
          className="lp-btn lp-btn--primary"
          target="_blank"
          rel="noopener noreferrer"
        >
          Entrar em contato →
        </a>
      </section>

      {/* Footer */}
      <footer className="lp-footer">
        <span className="lp-footer__logo">CANTRUS</span>
        <span className="lp-footer__copy">© 2026 Cantrus. Todos os direitos reservados.</span>
      </footer>
    </div>
  )
}
```

- [ ] **Step 2: Verificar TypeScript**

```bash
cd client && npx tsc --noEmit 2>&1 | grep -v node_modules
```

Expected: sem erros em `src/pages/LandingPage.tsx`.

- [ ] **Step 3: Commit**

```bash
cd ..
git add client/src/pages/LandingPage.tsx
git commit -m "feat(landing): add LandingPage component (unstyled)"
```

---

## Task 4: Criar os estilos da landing page

**Files:**
- Create: `client/src/pages/LandingPage.css`

- [ ] **Step 1: Criar `client/src/pages/LandingPage.css`**

```css
/* ── Landing Page — scoped via [data-page="landing"] ────────────────────────── */

[data-page="landing"] {
  font-family: var(--font-family);
  background: #111;
  color: #fff;
  min-height: 100vh;
}

[data-page="landing"] * {
  box-sizing: border-box;
}

/* Navbar */
.lp-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 32px;
  background: #111;
  border-bottom: 1px solid #2a2a2a;
  position: sticky;
  top: 0;
  z-index: 100;
}

.lp-nav__logo {
  font-size: 1.1rem;
  font-weight: 900;
  letter-spacing: 3px;
  color: #fff;
}

.lp-nav__links {
  display: flex;
  align-items: center;
  gap: 24px;
}

.lp-nav__links a {
  color: #9ca3af;
  text-decoration: none;
  font-size: 0.875rem;
  transition: color 0.15s;
}

.lp-nav__links a:hover {
  color: #fff;
}

.lp-nav__cta {
  background: #f59e0b !important;
  color: #000 !important;
  padding: 8px 18px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 0.875rem !important;
}

.lp-nav__cta:hover {
  opacity: 0.9;
}

/* Hero */
.lp-hero {
  padding: 80px 32px 64px;
  text-align: center;
  background: linear-gradient(160deg, #111 60%, #1a1500 100%);
  border-bottom: 1px solid #2a2a2a;
}

.lp-hero__label {
  display: inline-block;
  font-size: 0.75rem;
  color: #f59e0b;
  letter-spacing: 4px;
  text-transform: uppercase;
  margin-bottom: 16px;
}

.lp-hero__headline {
  font-size: clamp(1.75rem, 5vw, 3rem);
  font-weight: 900;
  color: #fff;
  line-height: 1.15;
  margin: 0 auto 12px;
  max-width: 600px;
}

.lp-hero__sub {
  font-size: clamp(1rem, 2.5vw, 1.375rem);
  font-weight: 700;
  color: #f59e0b;
  margin-bottom: 16px;
}

.lp-hero__body {
  font-size: 1rem;
  color: #6b7280;
  max-width: 420px;
  margin: 0 auto 32px;
  line-height: 1.6;
}

.lp-hero__actions {
  display: flex;
  gap: 12px;
  justify-content: center;
  flex-wrap: wrap;
}

/* Buttons */
.lp-btn {
  display: inline-block;
  text-decoration: none;
  padding: 12px 28px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 0.9375rem;
  transition: opacity 0.15s;
}

.lp-btn--primary {
  background: #f59e0b;
  color: #000;
}

.lp-btn--primary:hover {
  opacity: 0.9;
}

.lp-btn--ghost {
  border: 1px solid #3a3a3a;
  color: #9ca3af;
}

.lp-btn--ghost:hover {
  border-color: #6b7280;
  color: #fff;
}

/* Section label */
.lp-section-label {
  font-size: 0.75rem;
  color: #f59e0b;
  letter-spacing: 3px;
  text-transform: uppercase;
  margin-bottom: 24px;
  font-weight: 600;
}

/* Problema */
.lp-problem {
  padding: 56px 32px;
  background: #0f0f0f;
  border-bottom: 1px solid #2a2a2a;
}

.lp-problem__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  max-width: 640px;
  margin: 0 auto;
}

.lp-problem__card {
  background: #1a1a1a;
  padding: 14px 18px;
  border-radius: 6px;
  color: #9ca3af;
  font-size: 0.9rem;
  line-height: 1.4;
}

/* Funcionalidades */
.lp-features {
  padding: 56px 32px;
  background: #111;
  border-bottom: 1px solid #2a2a2a;
}

.lp-features__grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  max-width: 860px;
  margin: 0 auto;
}

.lp-feature-card {
  background: #1a1a1a;
  padding: 20px;
  border-radius: 6px;
  border-top: 2px solid #2a2a2a;
}

.lp-feature-card--highlight {
  border-top-color: #f59e0b;
}

.lp-feature-card__icon {
  font-size: 1.5rem;
  display: block;
  margin-bottom: 10px;
}

.lp-feature-card h3 {
  font-size: 0.9375rem;
  font-weight: 700;
  color: #fff;
  margin-bottom: 6px;
}

.lp-feature-card p {
  font-size: 0.8125rem;
  color: #6b7280;
  line-height: 1.5;
}

/* Como funciona */
.lp-how {
  padding: 56px 32px;
  background: #0f0f0f;
  border-bottom: 1px solid #2a2a2a;
}

.lp-how__steps {
  display: flex;
  gap: 16px;
  max-width: 720px;
  margin: 0 auto;
}

.lp-step {
  flex: 1;
  text-align: center;
  padding: 0 8px;
}

.lp-step__number {
  width: 36px;
  height: 36px;
  background: #f59e0b;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 12px;
  font-weight: 900;
  color: #000;
  font-size: 0.9375rem;
}

.lp-step h3 {
  font-size: 0.875rem;
  font-weight: 700;
  color: #fff;
  margin-bottom: 6px;
}

.lp-step p {
  font-size: 0.8125rem;
  color: #6b7280;
}

/* CTA Final */
.lp-cta {
  padding: 72px 32px;
  text-align: center;
  background: linear-gradient(160deg, #111 0%, #1a1500 100%);
  border-bottom: 1px solid #2a2a2a;
}

.lp-cta__headline {
  font-size: clamp(1.25rem, 3vw, 1.75rem);
  font-weight: 900;
  color: #fff;
  margin-bottom: 12px;
}

.lp-cta__sub {
  color: #6b7280;
  font-size: 0.9375rem;
  margin-bottom: 28px;
}

/* Footer */
.lp-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 32px;
  background: #0a0a0a;
  border-top: 1px solid #1a1a1a;
  flex-wrap: wrap;
  gap: 8px;
}

.lp-footer__logo {
  font-weight: 900;
  letter-spacing: 3px;
  font-size: 0.8125rem;
  color: #fff;
}

.lp-footer__copy {
  font-size: 0.75rem;
  color: #4b5563;
}

/* ── Responsividade ──────────────────────────────────────────────────────────── */

@media (max-width: 767px) {
  .lp-nav {
    padding: 12px 16px;
  }

  .lp-nav__links a:not(.lp-nav__cta) {
    display: none;
  }

  .lp-hero {
    padding: 56px 16px 48px;
  }

  .lp-problem {
    padding: 40px 16px;
  }

  .lp-problem__grid {
    grid-template-columns: 1fr;
  }

  .lp-features {
    padding: 40px 16px;
  }

  .lp-features__grid {
    grid-template-columns: 1fr;
  }

  .lp-how {
    padding: 40px 16px;
  }

  .lp-how__steps {
    flex-direction: column;
    gap: 24px;
  }

  .lp-cta {
    padding: 56px 16px;
  }

  .lp-footer {
    padding: 16px;
    justify-content: center;
    text-align: center;
  }
}

@media (min-width: 768px) and (max-width: 1023px) {
  .lp-features__grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
```

- [ ] **Step 2: Iniciar o servidor de desenvolvimento e verificar visualmente**

```bash
cd client && npm run dev
```

Abrir `http://localhost:5173` — deve mostrar a landing page escura com acento amarelo. Verificar: navbar, hero, seções, responsividade no mobile.

- [ ] **Step 3: Commit**

```bash
cd ..
git add client/src/pages/LandingPage.css
git commit -m "feat(landing): add landing page styles"
```

---

## Task 5: SEO — react-helmet-async

**Files:**
- Modify: `client/src/App.tsx`
- Modify: `client/src/pages/LandingPage.tsx`

- [ ] **Step 1: Adicionar `HelmetProvider` em `client/src/App.tsx`**

```tsx
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import { router } from '@/router'
import { queryClient } from '@/lib/queryClient'
import { setNavigateToLogin } from '@/lib/axios'

setNavigateToLogin(() => void router.navigate({ to: '/login' }))

function App() {
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </HelmetProvider>
  )
}

export default App
```

- [ ] **Step 2: Adicionar `Helmet` com meta tags em `LandingPage.tsx`**

Adicionar o import no topo:
```tsx
import { Helmet } from 'react-helmet-async'
import './LandingPage.css'
```

Adicionar como primeiro filho de `<div data-page="landing">`:
```tsx
<Helmet>
  <title>Cantrus — Gestão de Obras para Construção Civil</title>
  <meta
    name="description"
    content="Gerencie orçamentos, financeiro e estoque da sua construtora num só lugar. Pare de perder dinheiro no achismo."
  />
  <meta property="og:title" content="Cantrus — Gestão de Obras" />
  <meta
    property="og:description"
    content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil."
  />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="Cantrus — Gestão de Obras" />
  <meta
    name="twitter:description"
    content="Sistema de gestão para construtoras, empreiteiros e profissionais da construção civil."
  />
</Helmet>
```

- [ ] **Step 3: Verificar TypeScript**

```bash
cd client && npx tsc --noEmit 2>&1 | grep -v node_modules
```

Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
cd ..
git add client/src/App.tsx client/src/pages/LandingPage.tsx
git commit -m "feat(landing): add SEO meta tags via react-helmet-async"
```

---

## Task 6: Prerender estático com @prerenderer/plugin-vite

**Files:**
- Modify: `client/vite.config.ts`
- Modify: `client/src/main.tsx`

O plugin captura o HTML renderizado de `/` após o build (usando puppeteer headless) e salva como HTML estático. O `main.tsx` deve usar `hydrateRoot` quando detectar HTML pré-renderizado.

- [ ] **Step 1: Atualizar `client/vite.config.ts`**

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import Prerenderer from '@prerenderer/plugin-vite'
import PuppeteerRenderer from '@prerenderer/renderer-puppeteer'

export default defineConfig({
  plugins: [
    react(),
    Prerenderer({
      routes: ['/'],
      renderer: new PuppeteerRenderer({
        headless: true,
        renderAfterTime: 1000,
      }),
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
  },
})
```

- [ ] **Step 2: Atualizar `client/src/main.tsx` para suportar hydration**

```tsx
import '@/styles/tokens.scss'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const container = document.getElementById('root')!

if (container.hasChildNodes()) {
  hydrateRoot(
    container,
    <StrictMode>
      <App />
    </StrictMode>,
  )
} else {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
```

- [ ] **Step 3: Rodar o build e verificar o HTML pré-renderizado**

```bash
cd client && npm run build 2>&1 | tail -30
```

Expected: build completo sem erros. O prerender roda ao final e gera `dist/index.html` com o conteúdo da landing page em HTML estático.

- [ ] **Step 4: Verificar o HTML gerado**

```bash
grep -c "lp-hero__headline" dist/index.html
```

Expected: `1` (a headline está no HTML estático, não apenas no JS).

- [ ] **Step 5: Commit**

```bash
cd ..
git add client/vite.config.ts client/src/main.tsx
git commit -m "feat(landing): add static prerender for / route"
```

---

## Task 7: Atualizar WhatsApp e teste final

**Files:**
- Modify: `client/src/pages/LandingPage.tsx`

O número de WhatsApp está como placeholder `5500000000000`. Substituir pelo número real antes do deploy.

- [ ] **Step 1: Substituir o número de WhatsApp** (fazer quando tiver o número definitivo)

Localizar em `LandingPage.tsx`:
```tsx
href="https://wa.me/5500000000000"
```

Substituir com o número real no formato internacional sem `+` ou espaços:
```tsx
href="https://wa.me/55XXXXXXXXXXX"
```

- [ ] **Step 2: Teste visual completo**

```bash
cd client && npm run dev
```

Checklist:
- [ ] `http://localhost:5173/` — landing page abre sem redirecionar para `/login`
- [ ] Botão "Entrar →" leva para `/login`
- [ ] Após login com `admin@constru.dev` / `admin123`, redireciona para `/home` (não para landing page)
- [ ] Âncoras `#features` e `#how` funcionam
- [ ] Layout mobile OK abaixo de 767px (verificar no DevTools)
- [ ] Botão WhatsApp abre corretamente

- [ ] **Step 3: Commit final**

```bash
cd ..
git add client/src/pages/LandingPage.tsx
git commit -m "feat(landing): update WhatsApp contact number"
```
