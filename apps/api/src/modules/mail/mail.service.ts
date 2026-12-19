import { env } from '../../config/env.js';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  actionUrl?: string;
  actionToken?: string;
}

// In-memory capture used exclusively in automated tests (never in production)
const testOutbox: OutgoingEmail[] = [];
let testCaptureEnabled = env.NODE_ENV === 'test';

export function setTestOutboxCapture(enabled: boolean): void {
  if (env.NODE_ENV === 'production') {
    return;
  }
  testCaptureEnabled = enabled;
}

export function getTestOutbox(): readonly OutgoingEmail[] {
  return testOutbox;
}

export function clearTestOutbox(): void {
  testOutbox.length = 0;
}

export async function sendEmail(message: OutgoingEmail): Promise<void> {
  if (testCaptureEnabled && env.NODE_ENV !== 'production') {
    testOutbox.push(message);
    return;
  }

  if (env.MAIL_PROVIDER === 'resend') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => '');
      throw new Error(
        `Falha ao enviar e-mail via Resend (${response.status}): ${details.slice(0, 200)}`
      );
    }
    return;
  }

  // Console adapter for local development
  console.info(
    JSON.stringify({
      event: 'mail.console',
      to: message.to,
      subject: message.subject,
      actionUrl: message.actionUrl ?? null,
    })
  );
}

export function buildPasswordResetUrl(rawToken: string): string {
  return `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
}

export function buildEmailVerificationUrl(rawToken: string): string {
  return `${env.APP_BASE_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  rawToken: string
): Promise<void> {
  const actionUrl = buildPasswordResetUrl(rawToken);
  await sendEmail({
    to,
    subject: 'Core Planner — Redefinição de senha',
    text: [
      `Olá, ${name}.`,
      '',
      'Recebemos uma solicitação para redefinir a senha da sua conta no Core Planner.',
      `Acesse o link abaixo (válido por 30 minutos):`,
      actionUrl,
      '',
      'Se você não solicitou essa alteração, ignore este e-mail.',
    ].join('\n'),
    actionUrl,
    actionToken: rawToken,
  });
}

export async function sendEmailVerificationEmail(
  to: string,
  name: string,
  rawToken: string
): Promise<void> {
  const actionUrl = buildEmailVerificationUrl(rawToken);
  await sendEmail({
    to,
    subject: 'Core Planner — Confirme seu e-mail',
    text: [
      `Olá, ${name}.`,
      '',
      'Confirme seu endereço de e-mail no Core Planner acessando o link abaixo (válido por 24 horas):',
      actionUrl,
      '',
      'Se você não criou esta conta, ignore este e-mail.',
    ].join('\n'),
    actionUrl,
    actionToken: rawToken,
  });
}
