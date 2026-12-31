# Conexão do número pelo Cantrus

O print do usuário evidenciou uma lacuna: a página configurava o acompanhamento, mas não oferecia pareamento do número. O serviço Dash ainda não está publicado no projeto Railway do Cantrus (só API e Postgres encontrados), e a conexão de produção não foi provisionada. Esta entrega está preparada para revisão, sem merge ou deploy.

## Implementação

- Botão Conectar WhatsApp gera QR Code. Conectar pelo número gera código de pareamento para uso no mesmo celular. Estado é atualizado por consultas curtas somente durante o pareamento, sem polling em segundo plano.
- Habilitar acompanhamento aparece após o estado CONNECTED; conectar não começa a acompanhar conversas nem envia mensagens. Vínculos continuam explícitos por obra.
- Cancelar/desconectar exige confirmação, desvincula o aparelho e pausa acompanhamento, preservando os vínculos. Retomada exige conectar novamente.
- Cantrus expõe GET/POST/DELETE /integrations/whatsapp/connection, restritos a ADMIN e ao piloto de produção já existente. Sessão/origem são escolhidas no backend, não pelo navegador. Configuração substituída é bloqueada até revisão dos vínculos.
- Dash recebe o endpoint equivalente /api/v1/sessions/:id/connection com chave ADMIN, reutilizando WaManager. QR/code ficam só em memória, sem cache público; API do Cantrus valida e limita os campos retornados e descarta material de pareamento após conexão.
- QR e código não entram no armazenamento persistente do navegador, no banco do Cantrus ou na auditoria; auditoria registra somente ação e modo. Outros perfis e outros usuários em produção continuam bloqueados.
- Patch complementar do Dash atualizado em docs/integrations/whatsapp-dash.patch. Final de linha fixado em LF para permitir aplicação no Windows; git apply --reverse --check confirmou a correspondência com o clone local.

## Evidências

- Regressão inicial: quatro testes falharam com 404 por ausência dos endpoints, após corrigir um erro de tipo no helper do teste.
- Integrações WhatsApp/recuperação/piloto: 4 suítes/19 testes aprovados antes da última regressão adicional. Verificação final conexão + piloto: 2 suítes/8 testes aprovados, incluindo substituição da linha e empresa não provisionada.
- Frontend: lint aprovado; 26 arquivos/113 testes; build final aprovado. Servidor: build final aprovado.
- Dash: build, lint da nova rota e typecheck aprovados. Nenhuma migration nova.
- E2E com API e Postgres locais reais, origem simulada: QR, código pelo número, transição a conectado, ausência de persistência do código, vínculo e recuperação anteriores, acesso exclusivo em modo production e desconexão confirmada com pausa. PASS.
- Capturas desktop/mobile inspecionadas; nenhum overflow. Hierarquia ajustada para não oferecer Habilitar acompanhamento antes de parear. Detector Impeccable executado uma vez: nenhum achado.

Imagens: whatsapp/connection-qr-desktop.png e whatsapp/connection-code-mobile.png. QR/código nessas evidências são fixtures sem vínculo com conta real. Não foi realizado pareamento de número real.

## Falta para ativar em produção

Definir a URL/hospedagem do WhatsApp Dash. Serviço persistente precisa estar publicado, com banco, chave de criptografia, linha e chave de API ADMIN próprios; provisionar WHATSAPP_DASH_CONNECTIONS no backend da organização do piloto e configurar o webhook assinado. A pergunta sobre existência de uma URL pública foi enviada ao usuário e ainda aguarda resposta. Não publicar apenas um botão enquanto a conexão continua indisponível.
