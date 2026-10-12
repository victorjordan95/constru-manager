# Checklist Cantrus · conteúdo e uso real

Pedido: melhorar profundamente o checklist gratuito publicado. Titular autorizou pesquisa, criação e publicação na sessão de gestão do Cantrus. Intervenção delimitada no material existente, sem cadastro obrigatório, novo sistema de captura ou promessa de resultado.

Modo: Read, com conferência operável e passagem comercial no fim. Público: donos de pequenas empresas de reformas e empreiteiros. Sucesso: transformar lembretes em critérios verificáveis, evidências e próximas ações na obra escolhida.

Direção: preservar Tinta e Tijolo, Archivo local, marca L/cinco blocos, navy para ação, tijolo para abertura e valores de desvio. Conteúdo em papel/concreto, seis capítulos e conferência lateral no desktop/próxima ao início no celular. Produto e contato na lateral do desktop e ao final do conteúdo no celular. Hub e app fora do escopo. Sem comp raster ou novo mundo visual; extensão do material publicado.

Conteúdo: 24 conferências em escopo, custos, compras, execução, caixa e entrega. Como conferir e sinal de alerta por tema. Dois exemplos fictícios distinguem custo final de custo pago e saldo disponível de recebimento futuro. Roteiro de alteração, reunião semanal e plano de cinco dias úteis.

Interação: caixas nativas, contagem de conferências (sem score de risco ou liberação técnica), três próximos pontos em aberto por ordem editorial, marcações locais sem identificação, armazenamento indisponível, limpar, cópia com fallback, impressão de todos os capítulos. Sem entrada de dados financeiros reais.

Pesquisa em 12/10/2026: Sebrae/ASN (fluxo de caixa), DNIT (BDI), CBIC (ciclo da construção), Ministério do Trabalho (página oficial NR-18). Fontes no material. Seleção e exemplos são síntese editorial própria, sem certificação alegada. PDF antigo do Sebrae sobre orçamento redirecionou para catálogo ao abrir; não apresentado como integralmente lido nem como referência final.

Verificação: build/lint/testes existentes; navegador anônimo desktop/celular/largura real; marcar, restaurar ao recarregar, limpar, abrir todos, roteiro, destinos, foco/contraste e impressão sem capítulos omitidos. Revisão independente Impeccable antes de publicar. Drift preexistente: DESIGN.md ausente; não reparar sistema nesta solicitação.

## Decisões finais · 12/10/2026

Entrega em `client/public/materiais/checklist-obra.html`, `.css` e `.js`: 24 critérios em seis temas, seis sinais de alerta, dois exemplos fictícios, roteiro de alteração, cinco perguntas para reunião e plano de cinco dias úteis. Fontes primárias vinculadas no HTML. Sem captura obrigatória, novo analytics ou envio de mensagens; produto e contato permanecem destinos voluntários.

Conferência com checkboxes e acordeões nativos; primeiro tema aberto e controle para abrir/recolher todos. `localStorage` conserva apenas booleanos por item (`cantrus-checklist-v2`), sem dados pessoais ou financeiros. A contagem e os três próximos itens seguem prioridade editorial, sem score de risco. Mesmo em 24/24, o texto pede revisão das evidências pelos responsáveis e nova conferência quando houver mudanças; não libera tecnicamente a obra.

Layout observado: contêiner de 1184px, margens internas de 32px; abertura em duas colunas (1,35:1, intervalo de 64px) e leitura com lateral de 300px (intervalo de 48px). Em até 1000px, lateral de 260px e intervalo de 28px; em até 760px, coluna única, margens de 20px e conferência antes dos capítulos. Lateral estática porque seu conteúdo mede cerca de 1161px e precisa manter as ações finais acessíveis. Superfícies planas, separadores e cantos de 6px preservam o registro existente.

Tipo observado: Archivo variável local, display condensado (peso 860, largura 72, entrelinha 0,98); H1 limitado por `clamp(2.75rem,5vw,4rem)`, com regra mobile `clamp(2.75rem,9.7vw,4rem)`. H1 medido em 64px desktop e 44px mobile após ajuste. Texto principal de 16px/1,65, largura máxima de 72ch; números tabulares e valores dos exemplos destacados. Botões com altura mínima de 52px e foco de 3px.

Paleta da superfície: papel `#F4F6F8`, concreto `#E4E8ED`, divisórias `#BCC5CF`, tinta `#0E1F39`, navy `#1B3356`, tijolo `#8C2F1B` e creme `#FCF3ED`. Correção de contraste restrita a `--muted: #3C4C61` (7,11:1 no concreto; 8,08:1 no papel) e `--cream-dim: #FAEDE4` (7,21:1 no tijolo). `PRODUCT.md`, `Brand.tsx` e `brand.css` continuam como fontes existentes; os tokens globais não foram alterados nem substituídos pelos valores locais.

## Evidências e limites

Verificação visual em 1440×900, 390×844 e largura padrão de 1280×720, sem overflow horizontal e com fonte carregada. Evidências em `C:/freela/constru-manager/growth/checklist-v2-2026-10-12/`: `desktop-final.jpg`, `desktop-inicio-final.jpg`, `mobile-final.jpg`, `mobile-inicio-final.jpg`, `mobile-conferencia-final.jpg` e `mobile-temas-abertos.jpg`.

CUA confirmou marcar, restaurar e limpar, atingir 24/24 sem falsa liberação, abrir os seis temas e copiar o roteiro; zero erros de console na conferência. Impressão abriu a janela e o comando CDP excedeu o tempo de espera; Escape fechou a janela. Os seis capítulos ficaram abertos em `beforeprint`; o código conserva e restaura o estado anterior em `afterprint`. Não houve exportação de PDF nem auditoria de paginação.

Detector executado uma vez registrou warning `oversized-h1` com medida de 480; as medidas DOM posteriores foram 64px/44px. O detector não foi repetido e não é declarado limpo. Revisão completa Impeccable encontrou apenas contraste a corrigir; tipo, material, chão, estrutura e conteúdo corresponderam à direção recebida. Após o ajuste, verdict **Pass**, achado resolvido e nenhum pendente no escopo da revisão de contraste; sem certificação de PDF.

Build, lint e suíte client (25 arquivos, 109 testes) aprovados antes do lote final de cores. Na CI remota da [PR #8](https://github.com/victorjordan95/constru-manager/pull/8), em draft, client passou, E2E falhou e servidor ainda estava em execução na última consulta; resolução pendente de investigação dos logs. Commits `56d97bd` e `b021187`; sem confirmação de merge ou publicação deste lote. Ausência de `DESIGN.md` é drift preexistente fora do escopo: nenhuma criação de sistema ou sidecar, nem canonização desse drift.
