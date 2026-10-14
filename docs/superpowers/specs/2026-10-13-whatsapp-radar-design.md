# WhatsApp no Radar — integração sem IA

Pedido: esboçar o plano e aplicá-lo. Escopo confirmado: continuar conversando no WhatsApp; Cantrus acompanha documentos e pedidos de conversas escolhidas. Não há envio, central de atendimento, OCR, LLM ou baixa financeira automática.

## Contrato

- Operador provisiona conexões em WHATSAPP_DASH_CONNECTIONS, mapa JSON por organizationId com baseUrl, sessionId, apiKey e webhookSecret. Segredos ficam só no servidor. Uma linha remota não pode pertencer a duas organizações; a validação rejeita a configuração ambígua. Não aceitar URLs arbitrárias de usuários.
- ADMIN habilita a integração e escolhe conversas vinculadas a obras da própria empresa. O início do acompanhamento limita a importação; documentos antigos não viram uma avalanche de alertas.
- POST /integrations/whatsapp/webhook/:organizationId valida HMAC do corpo bruto e janela de cinco minutos; rejeita sessão divergente. Apenas conversas ativas selecionadas são persistidas. Persistência e classificação são transacionais antes do ACK, sem fila volátil.
- Fonte remota recebe endpoint de sincronização com cursor composto updatedAt+id; a reconciliação repete uma janela sobreposta e deduplica por linha+keyId. Atualizações tardias e empates de timestamp não podem ser descartados. Erros mantêm watermark anterior; lease persistente serializa as sincronizações.
- Regras determinísticas: documentos com indícios de boleto ou comprovante no nome/texto; solicitações recebidas contendo expressões explícitas e sem envio posterior após prazo configurado. Não inferir que qualquer documento é financeiro ou que leitura significa resolução.
- Mensagens editadas/excluídas são reavaliadas; revisão manual não é desfeita por reenvio do mesmo evento. Conferido, descartado, adiado e vínculo com custo da mesma obra são ações auditadas. Vincular não dá baixa nem cria custos.
- Documentos financeiros só para ADMIN/FINANCE. Solicitações sem resposta para ADMIN/SALES. SUPER_ADMIN sem organização não acessa a integração.
- Radar agrega sinais com paginação/contadores corretos, preserva regras anteriores e atualiza a cada 60 segundos. Tela de origem mostra somente a evidência selecionada, estado e ações.
- Mídia passa pelo backend autenticado e autorizado, com limite e download forçado. Nenhuma chave vai para navegador; não abrir o dash para usuários finais.
- Integração desabilitada, conversa removida ou obra cancelada deixam de produzir sinais; isso não comprova resolução. Não garantir todo o histórico do WhatsApp, apenas mensagens disponíveis no dash.

## Validação

Testes de assinatura/replay, direção e regras, tempo, isolamento empresa/papel, duplicatas, revisão e vínculo cruzado, recuperação após falha, empates de cursor, exclusão/edição. Suítes existentes, builds e lint; fluxo local com fonte simulada e banco isolado. Pareamento e implantação reais dependem da configuração operacional e não fazem parte desta execução.
