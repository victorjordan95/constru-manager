# Piloto privado do WhatsApp

Pedido: disponibilizar o recurso em produção exclusivamente para victorjordan95+admin@gmail.com por enquanto.

Com NODE_ENV=production, o servidor consulta o e-mail do usuário autenticado no banco. Os controles de perfil e organização permanecem obrigatórios. A conta autorizada acessa a configuração e evidências; outros usuários recebem 403 nos endpoints de configuração, mensagens, mídia, revisão, vínculos e sincronização. O Radar dessas contas continua funcionando sem itens, filtros ou contagens de WhatsApp, inclusive por consultas diretas de tipo ou estado da evidência. O endpoint de disponibilidade retorna somente um booleano da própria sessão.

O frontend consulta essa disponibilidade, esconde o botão e os filtros e redireciona URLs diretas de configuração/evidência ao Radar. Não exige novo login. Ambientes de desenvolvimento/teste conservam as fixtures e permissões de perfil anteriores. Webhooks assinados e o worker não mudaram. Não houve mudança de schema, credenciais, conexão ou envio de mensagens.

## Verificação local

- Regressão inicialmente falhou pela ausência do endpoint de disponibilidade.
- Jest: 3 suítes/16 testes aprovados, incluindo duas regressões com a política de produção e dois ADMIN da mesma organização, mais integração de WhatsApp e Radar existentes.
- Build de servidor e frontend aprovados; lint do frontend aprovado.
- Vitest: 26 arquivos/113 testes aprovados com VITE_API_BASE_URL local. Primeira execução sem a variável falhou na configuração de quatro suítes; corrigido o ambiente do comando, sem mudança no código.
- Navegador com API/Postgres reais locais e origem simulada: fluxo anterior completo aprovado, conta autorizada com botão e configuração acessíveis, outro ADMIN sem botão/filtros e com URLs diretas de configuração/evidência redirecionadas. Screenshot adicional: whatsapp/pilot-denied-mobile.png; relatório: whatsapp/acceptance.json.
- O primeiro assert de redirecionamento foi ajustado para aceitar a query canônica page=1&view=radar. O caminho já era corretamente /pending.

Nenhuma conversa real foi usada. O refinamento visual solicitado ao Claude permanece separado desta restrição de acesso.
