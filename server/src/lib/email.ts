import nodemailer from 'nodemailer';
import { env } from '../config/env';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: env.GMAIL_USER,
    pass: env.GMAIL_APP_PASSWORD,
  },
});

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<void> {
  await transporter.sendMail({
    from: `Cantrus <${env.GMAIL_USER}>`,
    to,
    subject: 'Redefinição de senha',
    html: `
      <p>Você solicitou a redefinição de senha da sua conta Cantrus.</p>
      <p><a href="${resetLink}">Clique aqui para redefinir sua senha</a></p>
      <p>O link expira em 1 hora. Se você não solicitou a redefinição, ignore este email.</p>
    `,
  });
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

// Generic sender on the same Gmail transport (no new provider, no new cost).
export async function sendEmail(email: OutgoingEmail): Promise<void> {
  await transporter.sendMail({
    from: `Cantrus <${env.GMAIL_USER}>`,
    to: email.to,
    subject: email.subject,
    html: email.html,
    text: email.text,
    headers: email.headers,
  });
}
