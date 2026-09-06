# Obras independentes

Direção aprovada na conversa: obra como registro independente, orçamento opcional, características e gastos próprios. Manter modelos como recurso secundário e agrupar navegação com accordion.

## Dados e compatibilidade

Work mantém o ID existente e recebe workNumber sequencial único, apresentado como OBR-000123. A sequência do banco evita colisões sob concorrência e numera registros antigos. saleId passa a opcional, com exclusão da venda desvinculando a obra. Cliente direto opcional, tipo de imóvel, área em m² e características pertencem à obra. Obras geradas pelo aceite continuam herdando cliente e receita da venda. Não criar vendas fictícias para obras manuais. Valores sem contrato e margem desconhecida aparecem como não definidos.

POST /works disponível para ADMIN e SALES. Validar cliente/responsável na mesma organização, campos e intervalo de datas. Leitura e custos continuam disponíveis a FINANCE. Aditivos permanecem dependentes de contrato; bloquear sua criação sem venda com erro explícito.

## Interface

Nova obra abre formulário inline na listagem, com nome obrigatório e demais informações opcionais. Detalhes permitem atualizar características sem perder campos em mudanças de status. Categorias sugeridas de gasto: Material, Mão de obra, Serviço, Equipamento, Transporte e Outros; preservar categorias existentes. Cada gasto tem descrição, etapa e comprovante opcionais. Serviços contratados são identificados pelos lançamentos da categoria Serviço, sem duplicar valores em outra fonte.

Dashboard dentro da obra: pagos por mês (data de pagamento), gastos por categoria e previsto versus realizado por etapa. Cancelados excluídos; custo pago por m² apenas com área positiva. Valores em centavos; textos e dados acessíveis acompanham gráficos. Diário, cronograma, arquivos e relatório permanecem disponíveis.

Sidebar com grupos Comercial, Obras, Financeiro e Administração; apenas grupo selecionado expandido por padrão, rota atual abre seu grupo, permissões preservadas. Modelos dentro de Obras como opção secundária. Layout deve funcionar em 390 px e teclado.

## Validação

Integração com PostgreSQL local isolado: criação sem venda, numeração concorrente, isolamento, permissões, edição/limpeza de características, gastos/pagamento/estorno e regressão de obra originada em orçamento. Testes de agregação cobrem datas de pagamento e cancelamentos. Build/lint/testes e E2E desktop/mobile, incluindo menu recolhível e ausência de overflow. Sem deploy nesta entrega.
