# Design: Time Comercial Global Reutilizável

**Data:** 2026-10-12  
**Status:** Aguardando revisão do usuário  
**Escopo:** pacote global de skills/agentes para marketing, vendas e crescimento de SaaS/produtos

## 1. Objetivo

Criar um time comercial reutilizável em qualquer projeto ou software. O time deve transformar o contexto de um produto em estratégia, presença digital, conteúdo, aquisição, vendas, onboarding, retenção e métricas.

O primeiro caso de uso será a migração de Constru Manager para Cantrus, mas nenhuma regra do time deverá depender de construção civil ou de uma marca específica.

## 2. Abordagens consideradas

### Agente monolítico

Um único prompt faria estratégia, conteúdo e vendas. É simples de iniciar, mas mistura responsabilidades, dificulta testes e tende a produzir decisões inconsistentes.

### Vários agentes independentes

Cada função teria seu próprio agente, sem coordenação central. Permite especialização, porém exige que o usuário faça manualmente o roteamento e consolide resultados.

### Abordagem recomendada: coordenador + especialistas

Um agente coordenador recebe o brief do projeto, escolhe os especialistas necessários e consolida os resultados. As especialidades ficam em referências modulares, podendo ser usadas diretamente ou pelo coordenador.

## 3. Componentes

### 3.1 Agente Coordenador Comercial

Responsabilidades:

- ler o perfil do projeto;
- identificar etapa do funil e objetivo da tarefa;
- acionar ou simular o especialista adequado;
- manter uma sequência coerente entre pesquisa, posicionamento, conteúdo, aquisição, vendas e retenção;
- consolidar entregáveis e pendências;
- separar recomendações, rascunhos prontos e ações que exigem aprovação humana.

O coordenador não deverá inventar dados do produto, assumir acesso a contas ou executar uma mudança externa sem confirmação explícita.

### 3.2 Especialistas

O pacote terá instruções separadas para:

1. estratégia, ICP e posicionamento;
2. pesquisa de mercado e concorrência;
3. conteúdo e copywriting;
4. mídia social e distribuição;
5. SEO e AEO;
6. prospecção e SDR;
7. qualificação, CRM e vendas;
8. propostas, follow-up e objeções;
9. onboarding e sucesso do cliente;
10. retenção, upsell e expansão;
11. métricas, experimentos e growth;
12. criação de presença digital e migração de marca.

### 3.3 Agente de presença digital

Esse especialista deverá tratar o cenário em que um produto ainda não possui canais. Ele produzirá:

- matriz de nome, posicionamento e mensagens;
- plano de domínio e URLs;
- estrutura de e-mail profissional e checklist de DNS;
- plano de criação de Instagram, LinkedIn e outros canais;
- bios, descrições, avatar e kit inicial;
- calendário editorial inicial;
- checklist de landing page, analytics e conversão;
- plano de migração de marca, redirects, links e materiais.

Ele não poderá criar contas, comprar domínio, alterar DNS ou publicar sem credenciais e aprovação humana.

## 4. Contexto por projeto

O time deverá aceitar um perfil opcional, preferencialmente em `growth/project-profile.yaml`, com:

- marca e nomes anteriores;
- produto e categoria;
- público-alvo e regiões;
- proposta de valor;
- modelo de preço;
- domínio atual e desejado;
- canais existentes;
- objetivos e restrições;
- permissões de publicação e contato.

Sem perfil, o coordenador fará perguntas mínimas e marcará hipóteses como hipóteses.

Os artefatos específicos do projeto ficarão em `growth/`, enquanto as instruções globais permanecerão no pacote de skills. Isso evita misturar regras do Cantrus com outros produtos.

## 5. Pacote global e instalação

O código-fonte versionado do pacote ficará em uma pasta de skills do repositório, com:

- `SKILL.md` do coordenador;
- referências dos especialistas;
- schemas e templates de brief, campanha, perfil e relatório;
- instruções de instalação/atualização no diretório global de skills do usuário.

A instalação global será feita no diretório de skills do Codex do usuário. A fonte versionada continuará sendo a referência para manutenção, revisão e evolução.

## 6. Fluxo de dados

```text
Perfil do projeto + solicitação
          ↓
Agente Coordenador Comercial
          ↓
Especialista(s) necessários
          ↓
Rascunho / análise / artefato / ação externa pendente
          ↓
Revisão e aprovação humana
          ↓
Execução autorizada e registro do resultado
```

Cada saída deverá informar objetivo, público, premissas, artefatos gerados, métricas sugeridas, riscos e próxima ação.

## 7. Guardrails

- Nunca armazenar tokens, senhas ou segredos nos arquivos do projeto.
- Nunca afirmar que uma conta, campanha, domínio ou publicação foi criada sem evidência.
- Pedir aprovação antes de mensagens em massa, publicação, compra, alteração de DNS, mudança de URL, desconto ou promessa comercial.
- Diferenciar claramente sugestão, rascunho pronto para aprovação e ação executada.
- Evitar claims não comprovados, depoimentos inventados e práticas de spam.
- Preservar marca, idioma, legislação e restrições de cada projeto.

## 8. Primeiro adaptador: Cantrus

O adaptador inicial usará Cantrus como marca principal e aproveitará a identidade “Tinta e Tijolo” registrada em [[Cantrus Identidade Visual 2026-10-12]]. O produto deverá fornecer o novo domínio antes da execução da migração.

O plano de migração deverá cobrir, sem executar automaticamente:

- inventário de URLs antigas;
- mapa de URLs novas e redirects;
- atualização de front-end, API, CORS, OAuth, e-mail e documentação;
- atualização de metadata, links, redes e materiais;
- verificação de autenticação, checkout e links públicos;
- plano de comunicação da mudança de marca.

## 9. Critérios de aceitação

1. O coordenador consegue operar sem conhecimento específico do Constru Manager.
2. Um novo projeto consegue fornecer somente um perfil e receber um plano comercial inicial.
3. Cada especialista possui entrada, saída e limites claros.
4. O cenário “sem e-mail, domínio ou Instagram” gera um plano de bootstrap completo.
5. Mudanças externas ficam pendentes de aprovação e não são alegadas como concluídas sem evidência.
6. O caso Cantrus consegue gerar um plano de rebranding e migração sem contaminar as regras globais.
7. O pacote possui documentação de instalação global e exemplos de uso.

## 10. Fora de escopo inicial

- criação automática de contas em provedores externos;
- compra automática de domínio;
- publicação autônoma em redes sociais;
- envio autônomo de campanhas ou prospecção em massa;
- CRM próprio, banco de dados ou painel novo;
- alteração imediata da URL do Cantrus sem domínio-alvo aprovado.
