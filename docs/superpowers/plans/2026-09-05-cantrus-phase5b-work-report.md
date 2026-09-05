# Cantrus Fase 5B, relatório da obra em PDF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o download de um relatório operacional da obra em PDF a partir da tela de detalhes.

**Architecture:** Um módulo isolado no client transforma o `WorkDetail` já carregado em um documento `jsPDF`, com paginação e textos em pt-BR. `WorkDetailPage` apenas controla o estado da ação, importa o gerador sob demanda, salva o arquivo e mostra feedback. Nenhuma API ou migration é necessária.

**Tech Stack:** React 19, TypeScript, Vitest, Playwright, jsPDF 4.

**Spec:** `docs/superpowers/specs/2026-09-05-cantrus-phase5b-work-report-design.md`

## Global Constraints

- Não criar endpoint, alteração de schema, migration ou variável de ambiente.
- O relatório é uma fotografia do `WorkDetail` carregado na tela.
- Não embutir imagens nem baixar assets privados durante a geração.
- Usar português do Brasil, datas brasileiras e valores em BRL.
- Usuários ADMIN, SALES e FINANCE podem exportar a obra que já conseguem consultar.
- O layout deve manter o vocabulário visual existente e não introduzir overflow em 390px.

---

### Task 1: Modelar o conteúdo e a geração do relatório

**Files:**
- Create: `client/src/features/works/workReportPdf.ts`
- Test: `client/src/features/works/workReportPdf.test.ts`

**Interfaces:**
- Consumes: `WorkDetail` de `client/src/features/works/types.ts` e formatadores existentes de `works.utils.ts`.
- Produces: `createWorkReportPdf(work: WorkDetail): { document: jsPDF; filename: string }`.

- [x] **Step 1: Escrever o teste vermelho para o nome seguro e os dados básicos**

Criar uma obra mínima com nome contendo acentos e espaços e afirmar que `createWorkReportPdf` retorna `relatorio-obra-reforma-cozinha.pdf`, um documento `jsPDF` e uma saída PDF não vazia. Incluir uma etapa, um diário, uma observação e um arquivo na fixture para verificar que o documento é criado com o conteúdo completo.

- [x] **Step 2: Rodar somente o teste para confirmar o RED**

Rodar `npm test -- src/features/works/workReportPdf.test.ts` no diretório `client`.

Esperado: falha porque `workReportPdf.ts` ainda não existe ou porque `createWorkReportPdf` ainda não está exportada. Não corrigir a falha criando implementação antes desta confirmação.

- [x] **Step 3: Implementar a geração mínima do PDF**

Criar `createWorkReportPdf` com estas regras concretas:

1. Instanciar `jsPDF` A4 retrato, margem de 18 mm e área inferior reservada para rodapé.
2. Normalizar o nome em minúsculas, remover diacríticos, trocar sequências não alfanuméricas por hífen, remover hífens nas extremidades e limitar o slug a 60 caracteres.
3. Desenhar o cabeçalho `RELATÓRIO DA OBRA`, nome, cliente, orçamento e data de geração.
4. Desenhar um resumo em duas colunas com status, progresso, valor da venda, recebido, responsável, endereço, início e fim planejados.
5. Desenhar os blocos `CRONOGRAMA`, `DIÁRIO DA OBRA`, `OBSERVAÇÕES`, `ARQUIVOS E EVIDÊNCIAS` e `HISTÓRICO`.
6. Usar `splitTextToSize` para nome de etapa, corpo de diário, observação, endereço e metadados longos.
7. Antes de cada linha, garantir espaço; quando não houver, adicionar página e reiniciar a posição vertical.
8. Renderizar mensagens `Nenhuma etapa registrada.`, `Nenhum registro no diário.`, `Nenhuma observação registrada.`, `Nenhum arquivo anexado.` e `Nenhuma alteração registrada.` quando as coleções estiverem vazias.
9. Listar arquivos sem buscar `downloadUrl`, apenas com nome, categoria, tamanho e data.
10. Retornar `{ document: doc, filename: `relatorio-obra-${slug || 'obra'}.pdf` }`.

- [x] **Step 4: Rodar o teste para confirmar o GREEN**

Rodar novamente `npm test -- src/features/works/workReportPdf.test.ts`.

Esperado: o teste passa sem warnings de runtime e confirma que a saída PDF possui bytes.

- [x] **Step 5: Commitar o gerador testado**

```bash
git add client/src/features/works/workReportPdf.ts client/src/features/works/workReportPdf.test.ts
git commit -m "feat: generate work report PDF"
```

### Task 2: Integrar o download na tela de detalhes

**Files:**
- Modify: `client/src/features/works/WorkDetailPage.tsx`
- Inspect: `client/src/features/works/works.css` (the existing `.page-actions` responsive rules are sufficient; no change required)
- Test: `e2e/specs/works.spec.ts`

**Interfaces:**
- Consumes: `createWorkReportPdf(work)` da Task 1.
- Produces: botão acessível `Baixar relatório` e download autenticado com o nome retornado pelo gerador.

- [x] **Step 1: Escrever o E2E vermelho para o download**

Adicionar um teste em `e2e/specs/works.spec.ts` que abra uma obra pela fixture `acceptedQuote`, espere o botão `Baixar relatório`, aguarde `page.waitForEvent('download')`, clique no botão e afirme que `download.suggestedFilename()` corresponde a `/^relatorio-obra-[a-z0-9-]+\.pdf$/`.

- [x] **Step 2: Rodar o E2E para confirmar o RED**

Com API e client locais disponíveis, rodar `npx playwright test e2e/specs/works.spec.ts -g "baixa relatório"` a partir da raiz.

Esperado: falha porque o botão ainda não existe.

- [x] **Step 3: Integrar estado, lazy import e feedback**

Adicionar `pdfGenerating` ao estado da página e `handleDownloadReport`. O handler deve:

```tsx
if (!work || pdfGenerating) return
setPdfGenerating(true)
try {
  const { createWorkReportPdf } = await import('./workReportPdf')
  const report = createWorkReportPdf(work)
  report.document.save(report.filename)
  toast.success('Relatório da obra baixado.')
} catch {
  toast.error('Não foi possível gerar o relatório. Tente novamente.')
} finally {
  setPdfGenerating(false)
}
```

Renderizar o botão no `.page-actions` antes do seletor de status. O botão não deve depender de `canEdit`, deve usar a classe de ação existente e deve trocar o texto para `Gerando relatório…` enquanto estiver desabilitado. Acrescentar apenas os ajustes de quebra de linha necessários para que o grupo de ações continue utilizável em telas estreitas.

- [x] **Step 4: Rodar o E2E para confirmar o GREEN**

Rodar novamente `npx playwright test e2e/specs/works.spec.ts -g "baixa relatório"`.

Esperado: o teste passa e o arquivo sugerido termina em `.pdf`.

- [x] **Step 5: Commitar a integração**

```bash
git add client/src/features/works/WorkDetailPage.tsx client/src/features/works/works.css e2e/specs/works.spec.ts
git commit -m "feat: add work report download"
```

### Task 3: Verificação completa e handoff

**Files:**
- Modify: `docs/superpowers/specs/2026-09-05-cantrus-phase5b-work-report-design.md` only if verification reveals a requirement correction.
- Modify: `docs/superpowers/plans/2026-09-05-cantrus-phase5b-work-report.md` by checking completed steps.

**Interfaces:**
- Consumes: commits das Tasks 1 e 2.
- Produces: branch pronta para revisão, sem deploy automático.

- [x] **Step 1: Rodar os testes do client**

Rodar `npm test`, `npm run lint` e `npm run build` em `client`.

Esperado: todos passam. A falha de integração do `server` por ausência de PostgreSQL local deve ser reportada separadamente, sem alterar o escopo do recurso.

- [x] **Step 2: Rodar o conjunto E2E de Obras e checar responsividade**

Rodar `npx playwright test e2e/specs/works.spec.ts` com os serviços locais disponíveis. Confirmar também que o teste existente de 390 px continua passando.

- [x] **Step 3: Executar a crítica visual e o detector do Impeccable**

Com o contexto de produto carregado, rodar `npx impeccable detect --json client/src/features/works/WorkDetailPage.tsx client/src/features/works/works.css`. Inspecionar o resultado; corrigir apenas problemas introduzidos pelo botão ou pelo grupo de ações.

- [x] **Step 4: Atualizar conhecimento durável**

Registrar a entrega na página Wiki `Cantrus Fase 5 Arquivos Diario 2026-09`, manter filtros avançados como próximo passo e atualizar `wiki/index.md` se uma nova página for criada.

- [ ] **Step 5: Commitar a verificação e preparar a integração**

```bash
git add docs/superpowers/specs/2026-09-05-cantrus-phase5b-work-report-design.md docs/superpowers/plans/2026-09-05-cantrus-phase5b-work-report.md
git commit -m "docs: plan work report delivery"
```

Não publicar esta branch automaticamente. Ao final, apresentar o estado da branch e as opções de revisar, integrar em `main` ou manter para depois.
