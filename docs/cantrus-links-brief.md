# Cantrus · página pública de links

Propósito: encaminhar visitantes do Instagram para material útil e caminhos comerciais do Cantrus sem autenticação. O titular pediu site na bio, sugeriu página tipo Linktree no próprio app, escolheu checklist gratuito como primeira ação e instruiu continuar.

Direção fixa: extensão das páginas públicas existentes, registro de marca Tinta e Tijolo. Reusar CantrusMark, Archivo, tokens de brand.css, tijolo/creme/navy e raios existentes. Sem alterar identidade global ou outras rotas. Composição estreita no celular, duas colunas no desktop; material gratuito em primeiro plano, demais caminhos em linhas claras, contato no fim. Nenhuma comp de imagem: implementação baseada no sistema existente e no formato explicitamente solicitado.

Escopo: rota pública /links fora do layout autenticado, checklist gratuito HTML com caixas de conferência e impressão/salvar PDF, produto, cadastro e conversa por contato comercial já usado pela landing. Sem captura obrigatória de e-mail, dados de cliente, backend novo ou analytics adicionais. URL canônica https://cantrus.vercel.app/links. Cadastro e demonstração não prometem preço, disponibilidade ou resultado.

Verificação: build e lint do cliente, testes existentes, abrir /links e checklist sem login em desktop e mobile, conferir ações e ausência de overflow. Detector e revisão independente Impeccable antes de publicar. Instagram exige celular para o campo Links; registrar como pendente até confirmação real, sem substituir por URL de texto não clicável.

## Registro da implementação e revisão · 2026-10-12

A rota mantém a decisão humana de colocar o checklist gratuito primeiro, seguido por produto, cadastro e contato. O checklist público existente usa fonte local, caixas de conferência e ação de imprimir/salvar PDF, sem backend novo ou captura obrigatória de e-mail. A composição implementada usa duas colunas acima de 760px e uma coluna em 760px ou menos, preservando CantrusMark, Archivo, superfícies tijolo/creme e raios de brand.css. Não houve comp ou concept seed: o formato estreito solicitado e o mundo visual existente já estavam definidos.

Evidências locais da revisão: `.impeccable/review/desktop.png`, `mobile.png`, `checklist-desktop.png` e `checklist-mobile.png`. TYPE, MATERIAL, GROUND, hierarquia e responsividade receberam match na revisão original. A disposition inicial foi fix apenas pelo foco âmbar do checklist, medido em 1,58:1. O contorno foi corrigido para navy (#1B3356), com 3px e contraste medido de 11,72:1. As capturas `keyboard-checkbox-mobile.png` e `keyboard-button-desktop.png`, no mesmo diretório e convertidas sem redimensionamento, registram o estado corrigido; foco no DOM e outline computado também foram confirmados. O verdict final foi Pass/final ship, com o item de foco resolvido e clear no âmbito dessa correção, sem extensão da aprovação a critérios novos.

Build e lint do cliente passaram, assim como os testes existentes (24 arquivos, 106 testes). O detector foi executado uma vez e retornou `[]`. A navegação anônima entre links e checklist, marcar/desmarcar caixas e voltar foram verificados. A impressão final e o destino externo do WhatsApp não foram acionados; essas ações não têm confirmação de execução neste registro. A inclusão efetiva no campo Links do Instagram continua pendente de confirmação no celular.

Drift preexistente: DESIGN.md está ausente. Por se tratar de extensão ordinária e de escopo estreito, não foi criado nem reparado documento de sistema ou sidecar; PRODUCT.md e tokens globais permanecem como fontes existentes. A composição e as decisões acima pertencem a esta rota e não constituem novas regras globais de design.
