import { Resend } from 'resend';
import { env } from '../config/env';

const resend = new Resend(env.RESEND_API_KEY);

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<void> {
  await resend.emails.send({
    from: 'Cantrus <noreply@cantrus.com.br>',
    to,
    subject: 'Redefinição de senha',
    html: `
      <p>Você solicitou a redefinição de senha da sua conta Cantrus.</p>
      <p><a href="${resetLink}">Clique aqui para redefinir sua senha</a></p>
      <p>O link expira em 1 hora. Se você não solicitou a redefinição, ignore este email.</p>
    `,
  });
}
