// TEXTOS DOS E-MAILS DO PERÍODO DE TESTE: edite aqui.
//
// - Cada parágrafo é uma linha da lista `paragraphs`.
// - Marcadores trocados no envio: {{empresa}}, {{obras}}, {{orcamentos}};
//   no D5 também {{data_cobranca}} e {{valor}}, lidos da assinatura na Stripe
//   (fim do teste e preço do plano). Sem esses dados o D5 não sai.
// - O botão leva ao link do próprio e-mail (D1: obras, D5: obras, D7: assinatura).
// - O rodapé com "parar de receber" é acrescentado sozinho em todos.
//
// O envio fica desligado (TRIAL_EMAILS_ENABLED) até o dono aprovar estes textos.

export type TrialEmailText = {
  subject: string;
  paragraphs: string[];
  button: string;
};

export const TRIAL_EMAIL_TEXTS: Record<'D1' | 'D5' | 'D7', TrialEmailText> = {
  D1: {
    subject: 'Crie sua primeira obra em 2 minutos',
    paragraphs: [
      'Olá, {{empresa}}!',
      'Sua conta no Cantrus está pronta. O primeiro passo é cadastrar uma obra: com ela você acompanha etapas, custos e orçamentos no mesmo lugar.',
      'Leva cerca de 2 minutos.',
    ],
    button: 'Criar minha primeira obra',
  },
  D5: {
    subject: 'Seu teste do Cantrus acaba em 2 dias',
    paragraphs: [
      'Olá, {{empresa}}!',
      'Seu período de teste termina em 2 dias.',
      'Até agora sua conta registrou {{obras}} obra(s) e {{orcamentos}} orçamento(s).',
      'Se não fizer nada, a assinatura continua: a primeira cobrança de {{valor}}/mês será em {{data_cobranca}}, no cartão informado no cadastro. Sem fidelidade.',
      'Para cancelar antes e não pagar nada, entre no Cantrus e vá em Configurações > Assinatura > Gerenciar assinatura.',
    ],
    button: 'Gerenciar assinatura',
  },
  D7: {
    subject: 'Seu teste do Cantrus acabou',
    paragraphs: [
      'Olá, {{empresa}}!',
      'Seu período de teste terminou e a assinatura não está ativa.',
      'Seus dados continuam guardados. Para voltar a usar, é só regularizar a assinatura.',
    ],
    button: 'Assinar o Cantrus',
  },
};

export const TRIAL_EMAIL_FOOTER =
  'Você recebe este e-mail porque criou uma conta no Cantrus. São no máximo 3 mensagens durante o teste.';
export const TRIAL_EMAIL_UNSUBSCRIBE_LABEL = 'Parar de receber estes e-mails';
