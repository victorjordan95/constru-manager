# Radar da Obra — evidências de implementação

Execução autorizada pelo pedido “implemente”, em 11/10/2026. Branch local `codex/radar-da-obra`, base `09e1c74`, worktree `C:/Users/PAULO CESAR/.codex/worktrees/radar-da-obra/constru-manager`. Código revisado em `f9d1258`; este registro e as capturas integram o commit final de evidências. O checkout original e suas alterações de landing foram preservados.

## Entrega

- `/pending`: briefing por papel, indicadores, até três próximas ações, concentração por obra, modos Radar/Foco/Lista, pesquisa e filtros.
- Quatro regras derivadas: etapa atrasada, parcela vencida com saldo, previsão acima do orçamento e custo sem comprovante. Datas usam `America/Sao_Paulo`, valores em centavos.
- Totais e projeções consideram todo o universo filtrado antes da paginação. Empresa, papel, assinatura e fonte são validados no servidor.
- Links abrem etapa, custo ou parcela exata, inclusive fora dos filtros atuais. Vincular comprovante existente ou enviado resolve a ausência; falha do vínculo permite repetir sem outro upload.
- Foco mantém a fila durante a sessão. Pular não resolve; confirmação exige consulta nova à origem, sem confiar em cache, ausência na página ou erro. A confirmação permanece até a próxima ação explícita. Nova sessão adota as sugestões atuais.
- Invalidação após mudanças, atualização periódica de 60 segundos quando visível e ao foco, além de atualização manual.

Sem migração, dependência nova, job ou envio de mensagem. As ideias “Amanhã começa hoje”, “E se?”, “Preparar a entrega” e “Pedido pronto” continuam futuras.

## Validação local

Banco isolado `127.0.0.1:5433/constru_manager_test`, PostgreSQL 16. Nenhum banco de produção ou provedor de armazenamento foi usado nos testes do Radar. O cenário de novo upload intercepta a API no navegador.

| Verificação | Comando | Resultado |
|---|---|---|
| Cliente | `npm --prefix client test -- --run` com `VITE_API_BASE_URL=http://localhost:3001` | 22 arquivos, 97 testes aprovados |
| Lint cliente | `npm --prefix client run lint` | Aprovado |
| Build cliente | `npm --prefix client run build` | Aprovado |
| Build servidor | `npm --prefix server run build` | Aprovado |
| Backend completo | `npm --prefix server test -- --runInBand --testTimeout=30000` | 51 suítes, 416 testes aprovados em 150 segundos |
| Jornadas do Radar | `npm run e2e:local -- e2e/specs/pending.spec.ts` | 13 aprovadas, incluindo 3 de autenticação |
| Jornadas gerais | `npm run e2e:local` | 45 aprovadas em 2,9 minutos |
| Capturas finais | `npm run e2e:local -- e2e/specs/pending.spec.ts --grep 'admin sees four rules'` | 4 aprovadas, incluindo 3 de autenticação |

O timeout padrão de 5 segundos falhou na preparação de uma fixture de segurança durante uma execução fria. A suíte completa passou com timeout de 30 segundos sem alteração de código para esconder a falha. O cliente exige a variável de URL acima ao testar módulos que importam a API. A geração Prisma usou os binários locais existentes indicados por `PRISMA_QUERY_ENGINE_LIBRARY` e `PRISMA_SCHEMA_ENGINE_BINARY`, mantendo a verificação de certificados.

Cobertura inclui isolamento entre empresas, restrições SALES/FINANCE, mais de 100 parcelas, saldo parcial e quitação, cancelamento e fechamento, orçamento ausente, datas de negócio, vínculo/idempotência/auditoria, busca sem perda de foco, origem removida, falha inicial e de atualização, modo foco offline e retorno com filtros preservados.

## Desempenho e interface

Fixture: 100 obras, 1.000 etapas, 2.000 custos e 1.000 parcelas, totalizando 4.100 pendências. Vinte requisições aquecidas preservam os totais completos: p95 de **174,03 ms**, **16 consultas SQL por resposta**, em Intel i5-8265U, Windows 10.0.26300, Node 22.22.1 e PostgreSQL 16 local. [Medição detalhada](radar-performance.json) registra os valores individuais e horário; meta de p95 de até 1.000 ms e no máximo 25 consultas por resposta verificada no teste. Medição local não representa garantia de latência em produção.

[Captura mobile, 390 px](radar-mobile.png) e [captura desktop, 1.440 px](radar-desktop.png), inspecionadas visualmente. A jornada verifica ausência de overflow nos dois tamanhos e usa dados fictícios.

## Revisão e limites

Um revisor independente encontrou quatro problemas importantes e um menor: confirmação baseada em cache, avanço automático após resolução, sessão esgotada sem novas missões, busca perdendo foco e falta de atualização manual. Todos foram corrigidos e a segunda revisão confirmou as correções, sem novo problema importante concreto. Regressões de navegador cobrem os comportamentos corrigidos.

O controller de pendências segue o padrão compacto de router existente. A exclusão de arquivos de obras fechadas mantém o comportamento preexistente; esta entrega bloqueia o novo vínculo em obra financeiramente fechada. Resolver na origem é a única forma de retirar uma pendência: não há dispensar/adiar persistente.

Entrega local, sem push, merge ou deploy. Para desativar o Radar, retirar sua navegação/rota do cliente e a montagem de `/pending` no servidor. Os endpoints aditivos de comprovante e parcela podem permanecer; não há migração a reverter.
