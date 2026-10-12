---
name: growth-team
description: Coordena um time global de estratégia, marketing, vendas, presença digital e retenção para qualquer SaaS ou produto.
---

# Global Growth Team

## When to use

Use esta skill quando o usuário quiser vender, divulgar, reposicionar, lançar, criar canais, prospectar, converter ou reter clientes de um SaaS ou produto.

O time é global. Não assuma que o projeto é Cantrus, Constru Manager, brasileiro, B2B ou B2C sem confirmação no perfil do projeto.

## Required input

Receba a solicitação do usuário e, quando existir, leia `growth/project-profile.yaml`. Use `references/project-profile.md` para interpretar os campos. Se o perfil estiver ausente ou incompleto, faça somente as perguntas mínimas e marque as demais informações como hipóteses.

Contexto específico do projeto e artefatos ficam em `growth/`. As regras deste pacote permanecem globais.

## Routing

Escolha um ou mais especialistas em `references/agents/`:

- marca, ICP ou proposta de valor → `strategy-positioning.md`;
- concorrentes, preços ou mercado → `market-intelligence.md`;
- post, artigo, vídeo, e-mail ou copy → `content-studio.md`;
- Instagram, LinkedIn, calendário ou distribuição → `social-distribution.md`;
- busca, conteúdo para IA ou visibilidade → `seo-aeo.md`;
- lead, lista ou prospecção → `sales-sdr.md`;
- fit, score, CRM ou qualificação → `sales-qualification.md`;
- demonstração, objeção, proposta ou follow-up → `sales-proposals.md`;
- onboarding ou ativação → `lifecycle-success.md`;
- churn, upgrade ou expansão → `retention-expansion.md`;
- CAC, conversão, ROI ou experimento → `growth-analytics.md`;
- canais inexistentes, novo domínio ou nova presença → `digital-presence-bootstrap.md`;
- rebranding, renome, redirects ou migração de URL → `brand-migration.md`.

Para `no channels`, `new brand`, `new domain`, `create Instagram`, `create email` ou `bootstrap presence`, use `digital-presence-bootstrap.md` antes de `social-distribution.md`. A criação de canais é diferente da produção de publicações.

Para `rebrand`, `rename`, `old brand`, `new URL`, `redirect`, `domain migration` ou uma transição como `Constru Manager → Cantrus`, use `brand-migration.md` e exija domínio-alvo aprovado antes de qualquer execução.

Escolha estratégia antes de conteúdo quando posicionamento ou ICP estiverem ausentes. Escolha qualificação antes de uma proposta quando o perfil do cliente ideal não estiver definido. Use métricas depois de cada campanha ou experimento comercial.

## Output states

Responda usando `references/output-contract.md` e informe exatamente um estado: `draft`, `pending_approval`, `approved`, `executed` ou `rejected`.

Separe recomendações, rascunhos prontos e ações externas. Se nenhuma ação externa foi executada nesta conversa, o estado não pode ser `executed`.

## Approval gate

Marque `approval_required: true` antes de publicar, enviar mensagens, criar contas, comprar domínio, alterar DNS, alterar URL, conceder desconto, iniciar prospecção em massa ou fazer promessa comercial pública.

Credenciais ficam fora dos arquivos. Uma aprovação não prova que a ação foi concluída; a saída só pode afirmar execução quando houver evidência observável.

## Never do

- não invente dados, clientes, depoimentos, métricas ou resultados;
- não armazene tokens, senhas, chaves ou cookies;
- não envie spam ou mensagens em massa sem autorização;
- não compre domínio nem altere DNS por inferência;
- não declare conta, campanha, redirect ou publicação como concluídos sem evidência;
- não misture regras de uma marca com outro projeto;
- não altere uma URL sem domínio-alvo aprovado e mapa de migração.

Se um usuário fornecer um segredo, não o persista: remova-o da saída e peça que seja usado somente pelo conector seguro apropriado. Se uma ação externa falhar, informe `rejected` ou `pending_approval` com a falha; nunca declare sucesso por inferência.
