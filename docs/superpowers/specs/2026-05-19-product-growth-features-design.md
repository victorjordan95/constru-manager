# Product Growth Features — Design Spec

**Date:** 2026-05-19
**Project:** Cantrus (constru-manager)
**Scope:** Features de crescimento focadas em aquisição de leads e diferenciação de valor percebido

---

## Contexto Estratégico

O Cantrus tem produto funcional e diferencial técnico claro: **fluxo de caixa automático vinculado a orçamentos**. O principal obstáculo de crescimento é duplo:

- **"Excel tá bom"** — leads não enxergam necessidade antes de usar
- **"É caro"** — falta de ROI explícito antes de assinar

O decisor de compra é o empreiteiro solo ou dono de pequena construtora — também o principal usuário. Isso significa que **velocidade para o "aha moment"** e **resultado visível rápido** são determinantes para conversão.

### Abordagem Estratégica Aprovada

Dois eixos combinados:

| Eixo | Objetivo | Problema que resolve |
|------|----------|----------------------|
| **A — "Mostre o dinheiro"** | Tornar o ROI visceral dentro do produto | "É caro" → ROI evidente |
| **B — "Cavalo de Troia"** | Cada PDF/link enviado vira peça de marketing | "Excel tá bom" → distribuição orgânica |

---

## Restrição Global

> O fluxo manual existente — criar orçamento → baixar PDF → enviar por WhatsApp → aceitar manualmente no sistema — **não é modificado**. Todas as features deste spec são aditivas. Nenhum botão ou ação existente é removido.

---

## Bloco A — ROI Visceral

### A1 — Dashboard "Saúde do Negócio"

**Objetivo:** Transformar a home em um painel executivo que entrega valor nos primeiros 30 segundos de uso ou demo.

**Localização:** Rota `/` (ou `/dashboard`) após login, substitui ou expande o dashboard atual.

**Cards:**

| Card | Dado | Fonte |
|------|------|-------|
| Faturamento do mês | Receitas pagas no mês atual vs mês anterior (delta %) | `CashTransaction` |
| Orçamentos em aberto | Quantidade em `PENDING_REVIEW` + valor total em jogo | `Quote` / `QuoteVersion` |
| Inadimplência | Parcelas vencidas há mais de 7 dias + valor acumulado | `Installment` |
| Próximos vencimentos | Parcelas a receber nos próximos 15 dias | `Installment` |

**Comportamento:**
- Atualização em tempo real (refetch a cada navegação)
- Cards clicáveis — levam para a listagem filtrada correspondente
- Papel ADMIN e FINANCE veem todos os cards; SALES vê apenas orçamentos em aberto

**Por que converte:** Em demo ao vivo, o lead vê informação que levaria 1h pra montar no Excel — esse é o "aha moment" antes de assinar.

---

### A2 — Margem Real por Orçamento

**Objetivo:** Mostrar ao empreiteiro a rentabilidade real de cada obra, automaticamente.

**Localização:** Card dedicado na página de detalhe do orçamento (`/quotes/:id`).

**Cálculo:**
```
Valor Total do Orçamento
(-) Custo dos Materiais (soma de produto.basePrice × quantidade dos itens)
(-) Mão de Obra (laborCost)
(=) Margem Bruta (R$ e %)
```

**Semáforo visual:**
- 🟢 Verde: margem ≥ 20%
- 🟡 Amarelo: margem entre 10% e 20%
- 🔴 Vermelho: margem < 10%

**Requisito de dados:** Os produtos já têm `basePrice` no schema (custo antes do markup). Se `basePrice` for zero para algum item, a margem exibe "Dados incompletos" com link para revisar o cadastro do produto.

**Orçamentos multi-seção:** Margem calculada por seção + margem global consolidada.

**Por que diferencia:** Excel pode ter essa conta, mas exige montagem manual. Aqui sai automático — empreiteiro que nunca calculou margem vai levar susto positivo.

---

### A3 — Projeção de Caixa (Próximos 3 meses)

**Objetivo:** Mostrar saldo futuro projetado com base em compromissos já cadastrados.

**Localização:** Seção adicional no `FinanceDashboardPage`, abaixo do gráfico de fluxo de caixa existente.

**Lógica:**
- Para cada um dos próximos 3 meses: soma parcelas com status `PENDING` ou `OVERDUE` com vencimento no mês + soma despesas fixas programadas para o mês
- Projeta saldo: `saldo_atual + Σ entradas_previstas - Σ saídas_previstas`

**Display:**
```
Junho:   +R$ 12.400 entrar  /  -R$ 3.200 sair  →  Saldo projetado: +R$ 9.200
Julho:   + R$  8.700 entrar  /  -R$ 3.200 sair  →  Saldo projetado: +R$ 5.500
Agosto:  + R$  2.100 entrar  /  -R$ 3.200 sair  →  ⚠️ Saldo projetado: -R$ 1.100
```

**Alerta:** Mês com projeção negativa recebe destaque visual (laranja/vermelho) e texto: *"Atenção: saldo projetado negativo em agosto. Revise seus compromissos."*

**Por que diferencia:** Equivale ao trabalho de um contador por R$ 800/mês — entregue automaticamente.

---

### A4 — Alerta de Estouro de Margem por Obra

**Objetivo:** Notificar quando o custo real de materiais usados ultrapassa o orçado.

**Trigger:** Quando a baixa automática de estoque (ao aprovar orçamento) fizer o custo acumulado ultrapassar a margem estimada em A2.

**Display:** Notificação interna no app (banner ou badge) com texto:
*"Atenção: os materiais usados na Obra [título] já ultrapassaram o orçado em R$ 1.200."*

**Escopo:** Apenas orçamentos com status `ACCEPTED` e com `cost` cadastrado nos produtos.

---

## Bloco B — Cavalo de Troia

> Todas as features deste bloco são **opcionais e aditivas**. O fluxo manual (baixar PDF → enviar no WhatsApp → aceitar manualmente) continua disponível exatamente como hoje.

### B1 — Portal de Aprovação do Cliente

**Objetivo:** Gerar um link público onde o cliente final pode visualizar e aprovar o orçamento sem precisar de login — transformando cada orçamento enviado em vitrine do Cantrus.

**Fluxo:**
1. Empreiteiro acessa detalhe do orçamento → clica **"Gerar link para cliente"**
2. Sistema gera token único e imutável associado à versão atual do orçamento
3. Link gerado: `cantrus.app/o/:token`
4. Empreiteiro copia e envia pelo canal que preferir (WhatsApp, email, etc.)

**Página pública (`/o/:token`):**
- Visualização do orçamento (versão leve, sem dados internos como custo e margem)
- Botão **"Aprovar este orçamento"**
- Botão **"Solicitar revisão"** (abre campo de texto livre; mensagem chega como comentário interno no orçamento)
- Rodapé: *"Powered by Cantrus"*

**Ao aprovar:**
- Status do orçamento muda para `ACCEPTED` automaticamente
- Empreiteiro recebe notificação interna
- Token é invalidado (link não funciona mais após aceite)

**Segurança:**
- Token é UUID v4 — não enumerável
- Página pública não expõe dados financeiros internos (custo, margem, histórico de revisões)
- Link expira em 30 dias se não houver interação

---

### B2 — Compartilhamento via WhatsApp com 1 clique

**Objetivo:** Reduzir fricção no envio do link do portal para o cliente final.

**Localização:** Botão **"Enviar pelo WhatsApp"** na página de detalhe do orçamento, ao lado do botão de download de PDF existente.

**Comportamento:**
- Abre `https://wa.me/?text=<mensagem_encodada>` em nova aba
- Mensagem pré-formatada:

> *"Olá [Nome do Cliente], segue o orçamento para [título do orçamento]. Você pode visualizar e aprovar diretamente neste link: cantrus.app/o/:token"*

- Se o link ainda não foi gerado, gera automaticamente antes de abrir o WhatsApp
- Se o orçamento não tem título, usa "seu orçamento"

**Nota:** Não integra com WhatsApp Business API neste escopo — apenas `wa.me` (deep link). Sem custo de infraestrutura.

---

### B3 — Registro de Aceite Digital

**Objetivo:** Documentar o aceite do cliente com validade comprobatória — resolve a dor de quem já levou calote.

**Trigger:** Quando cliente clica "Aprovar" no portal (B1).

**Dados registrados:**
- Timestamp UTC do aceite
- IP do dispositivo
- Nome digitado pelo cliente (campo obrigatório antes de confirmar: *"Digite seu nome completo para confirmar o aceite"*)

**PDF de aceite:**
- Rodapé adicionado ao PDF do orçamento existente:
  ```
  Aprovado por: João da Silva
  Data e hora: 19/05/2026 às 14:32 (BRT)
  ```
- Disponível para download no detalhe do orçamento após o aceite

**Aceite manual continua:** Quando o empreiteiro aceita manualmente pelo botão existente, não há registro de aceite digital — comportamento atual preservado.

---

### B4 — Trial Freemium com Marca d'Água

**Objetivo:** Permitir uso gratuito limitado com marca d'água no PDF — transforma usuários gratuitos em canal de aquisição.

**Plano gratuito:**
- Até 3 orçamentos/mês
- PDF gerado com marca d'água no rodapé: *"Gerado com Cantrus — cantrus.app"*
- Portal de aprovação (B1) disponível — o link público também exibe o branding

**Plano pago:**
- PDF limpo com logo da empresa (comportamento atual)
- Marca d'água removida
- Orçamentos ilimitados

**Por que funciona para aquisição:** O cliente final do empreiteiro gratuito vê o Cantrus em cada PDF/link recebido — loop viral sem custo de marketing.

---

## Priorização Sugerida

| # | Feature | Impacto | Esforço | Prioridade |
|---|---------|---------|---------|------------|
| 1 | A1 — Dashboard Saúde do Negócio | Alto | Médio | 🔴 Alta |
| 2 | B1 — Portal de Aprovação | Alto | Alto | 🔴 Alta |
| 3 | A2 — Margem por Orçamento | Alto | Baixo | 🔴 Alta |
| 4 | B2 — Compartilhar via WhatsApp | Médio | Baixo | 🟡 Média |
| 5 | A3 — Projeção de Caixa | Médio | Médio | 🟡 Média |
| 6 | B3 — Registro de Aceite Digital | Médio | Médio | 🟡 Média |
| 7 | A4 — Alerta de Estouro de Margem | Médio | Alto | 🟢 Baixa |
| 8 | B4 — Freemium com Marca d'Água | Alto | Alto | 🟢 Baixa* |

*B4 tem dependência da estratégia de pricing definida com o time comercial.

---

## Fora do Escopo

- Integração com WhatsApp Business API
- Assinatura digital com validade jurídica (ICP-Brasil)
- App mobile nativo
- Integração com contador / nota fiscal
- Formulário de captura de leads na landing page
- Animações / onboarding interativo
