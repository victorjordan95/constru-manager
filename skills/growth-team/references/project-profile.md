# Project Profile

O perfil descreve somente o projeto consumidor. Ele pode ser YAML em `growth/project-profile.yaml` e nunca deve conter segredos.

## Fields

- `brand`: nome público atual da marca.
- `previous_brands`: nomes anteriores que precisam ser reconhecidos em migrações.
- `product`: nome e descrição curta do produto.
- `category`: categoria do produto.
- `audience`: público, segmentos e comprador.
- `regions`: países, idiomas e regiões atendidas.
- `value_proposition`: resultado prometido e problema resolvido.
- `pricing`: planos, moeda, período e restrições conhecidas.
- `current_domain`: domínio atual confirmado, se houver.
- `desired_domain`: domínio desejado, apenas quando informado e aprovado.
- `channels`: canais existentes e seus estados; lista vazia significa que nenhum canal foi confirmado.
- `goals`: objetivos comerciais mensuráveis.
- `constraints`: limites legais, de marca, orçamento, equipe ou prazo.
- `permissions`: ações que estão autorizadas e ações que continuam pendentes.

## Missing data

Quando um campo necessário estiver vazio, o coordenador deve registrar a lacuna em `assumptions`, fazer a pergunta mais importante e continuar apenas com entregáveis que não dependam da resposta.
