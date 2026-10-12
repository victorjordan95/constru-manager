# Instalação do Global Growth Team

## Instalar globalmente

O pacote versionado está em `skills/growth-team/`. Escolha o diretório global de skills do Codex e rode primeiro em modo de simulação:

```powershell
.\scripts\install-growth-team.ps1 -Destination "C:\Users\<user>\.codex\skills" -WhatIf
```

Se o destino estiver correto, repita sem `-WhatIf`:

```powershell
.\scripts\install-growth-team.ps1 -Destination "C:\Users\<user>\.codex\skills"
```

O instalador atualiza somente a pasta `growth-team` dentro do destino escolhido e não remove arquivos antigos. Ele não lê, copia ou cria segredos.

## Usar em um projeto

1. Copie `skills/growth-team/templates/project-profile.yaml` para `growth/project-profile.yaml`.
2. Preencha produto, público, proposta, objetivos e permissões sem inserir credenciais.
3. Use `templates/brief.md` para uma solicitação comercial.
4. Invoque `growth-team` para que o coordenador selecione os especialistas.
5. Para usar um especialista diretamente, consulte o arquivo correspondente em `references/agents/`.

Artefatos específicos devem ficar em `growth/`; as instruções globais não devem ser alteradas para acomodar apenas um projeto.

## Aprovação e execução

O time gera rascunhos e planos por padrão. Publicação, envio de mensagens, criação de contas, compra de domínio, DNS, redirects, alteração de URL, descontos e promessas públicas permanecem `pending_approval` até haver autorização e evidência.

Nunca coloque tokens, senhas, cookies ou chaves nos perfis e artefatos.

## Primeiro exemplo: Cantrus

O perfil de exemplo está em `examples/cantrus-project-profile.yaml`. Ele reconhece a mudança de Constru Manager para Cantrus, usa a direção “Tinta e Tijolo” e deixa o domínio-alvo vazio de propósito. A migração só pode avançar depois que o domínio for escolhido e aprovado.
